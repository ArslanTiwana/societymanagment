import { randomBytes } from 'node:crypto'
import { check, line } from '../validation.mjs'
import { deny, key } from '../access/core.mjs'
import { sync } from '../org/sync.mjs'
import { approvalCount, rights as powers } from '../org/service.mjs'
import { clearance } from '../certificates/clearance.mjs'

const stamp = (ctx, event) => ({ event, actor: ctx.actor.login, at: new Date().toISOString() })
export async function outstanding(ctx, { property, file_id }) {
  const dues = await clearance(ctx, property, file_id)
  return dues.balance + dues.fileDue
}
export async function configure(ctx, config) {
  deny(ctx.rights.configure)
  const where = { society: ctx.slug, module: ctx.code }
  await ctx.model.service_settings.upsert({
    where: { society_module: where },
    create: { ...where, config },
    update: { config },
  })
  ctx.config = config
}
async function attachments(ctx, id, docs = []) {
  check(Array.isArray(docs) && docs.length <= 12, 'Attach up to twelve documents.')
  let size = 0
  for (const doc of docs) {
    const name = line(doc?.name, 'File name', 140),
      label = line(doc?.label, 'Document type', 100)
    check(typeof doc.data === 'string' && /^[\da-zA-Z+/]+={0,2}$/.test(doc.data), 'Choose a valid file.')
    const bytes = Buffer.from(doc.data, 'base64')
    size += bytes.length
    check(size <= 2800000, 'Upload at most 2.8 MB at a time.')
    const mime =
      bytes.subarray(0, 5).toString() === '%PDF-'
        ? 'application/pdf'
        : bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
          ? 'image/png'
          : bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
            ? 'image/jpeg'
            : null
    check(mime, 'Use a PDF, JPEG or PNG file.')
    await ctx.model.case_documents.create({
      data: { case_id: id, society: ctx.slug, name, label, mime, content: bytes, actor: ctx.actor.login },
    })
  }
}
export async function attach(ctx, item, b) {
  deny(ctx.resident ? ctx.actor.id === item.applicant : ctx.rights.edit)
  check(!item.closed_at && b.documents?.length, 'Choose documents for an open case.')
  check(
    item.documents.length + b.documents.length <= 50,
    'This case already has the maximum number of documents.',
  )
  await attachments(ctx, item.id, b.documents)
  await updateCase(ctx, item, {}, 'Supporting documents added')
  return { id: item.id }
}
export async function createCase(ctx, values, docs = []) {
  deny(ctx.rights.create)
  const { model, slug: society, code: module } = ctx
  const { title, property, file_id, applicant, status, data } = values
  if (ctx.resident) deny(applicant === ctx.actor.id)
  if (property)
    check(
      ctx.properties.some((p) => p.id === key(property)),
      'Select an available property.',
    )
  if (file_id)
    check(
      ctx.files.some((f) => f.id === key(file_id)),
      'Select a current file.',
    )
  const prefix = { '09': 'POS', 10: 'TR', 11: 'CERT', 12: 'BLD', 15: 'VEH', 16: 'WRK', 17: 'VIS', 18: 'INC' }[
    module
  ]
  const reference = prefix + '-' + ctx.day.slice(0, 4) + '-' + randomBytes(5).toString('hex').toUpperCase()
  const item = await model.service_cases.create({
    data: {
      society,
      module,
      title,
      property: property || null,
      file_id: file_id || null,
      applicant: key(applicant),
      status,
      data,
      reference,
      history: [stamp(ctx, ctx.resident ? 'Submitted online' : 'Submitted at office')],
    },
  })
  await attachments(ctx, item.id, docs)
  const { charges, applications } = ctx.society.rules
  const override = module === '11' ? data.rules?.steps || [] : []
  const address = ctx.properties.find((p) => p.id === property)
  await model.work_items.create({
    data: {
      society,
      module,
      case_id: item.id,
      title: title + ' · ' + reference,
      approval: true,
      block: address?.location?.Block || null,
      snapshots: { charges, applications },
      routing: { override },
    },
  })
  if (ctx.org) await sync(ctx.db, ctx.society)
  return item
}
export async function updateCase(ctx, item, patch, event) {
  const { model, slug: society, code: module, actor } = ctx
  const { close, letter, issued, expires, revoked, ...fields } = patch
  const data = { ...fields, history: [...item.history, stamp(ctx, event)] }
  if (close) data.closed_at = new Date()
  if (letter) {
    data.letter = letter
    data.issued = new Date(issued || ctx.day)
    if (module === '11') data.token = randomBytes(32).toString('hex')
  } else if (issued) data.issued = new Date(issued)
  if (expires) data.expires = new Date(expires)
  if (revoked) data.revoked_at = new Date()
  const saved = await model.service_cases.update({ where: { society, module, id: item.id }, data })
  if (close)
    await model.work_items.updateMany({
      where: { case_id: item.id, society, resolved_at: null },
      data: {
        resolved_at: new Date(),
        resolution: event,
        resolved_by: actor.super ? actor.id : null,
        resolved_staff: actor.super ? null : actor.id,
      },
    })
  return saved
}
export function currentReview(ctx, w) {
  if (!ctx.org || !w?.routing.steps?.length || w.routing.complete || ctx.resident) return null
  const { index, steps } = w.routing,
    permit = powers(ctx, w)
  return {
    step: steps[index],
    position: index + 1,
    total: steps.length,
    approve: !!permit.approve,
    reject: !!permit.reject,
    final: index + approvalCount(ctx, w) >= steps.length,
  }
}
export async function resetReview(ctx, item, steps = []) {
  await ctx.model.work_items.updateMany({
    where: { society: ctx.slug, case_id: item.id, resolved_at: null },
    data: {
      routing: { override: steps },
      department_id: null,
      unit_id: null,
      assigned_to: null,
      approval: true,
    },
  })
  if (ctx.org) await sync(ctx.db, ctx.society)
}
// Approval of the application can precede handover or issuance. Keep the
// linked work open until the module closes the case in the same transaction.
export async function review(ctx, item, approve, reason) {
  deny(!ctx.resident && (approve ? ctx.rights.approve : ctx.rights.reject))
  const work = await ctx.model.work_items.findFirst({
    where: { society: ctx.slug, case_id: item.id, resolved_at: null },
  })
  check(work && !item.closed_at, 'The application is no longer awaiting review.', 409)
  const perm = currentReview(ctx, work)
  if (!perm) {
    await ctx.model.work_items.update({
      where: { id: work.id, society: ctx.slug },
      data: { approval: false, escalated: false },
    })
    return true
  }
  deny(approve ? perm.approve : perm.reject)
  const routing = work.routing
  const steps = routing.steps.slice(routing.index, routing.index + (approve ? approvalCount(ctx, work) : 1))
  routing.index += steps.length
  routing.decisions.push({
    ...stamp(ctx, approve ? 'Approved' : 'Rejected'),
    steps,
    note: reason ? line(reason, 'Decision note', 300) : '',
  })
  const final = !approve || routing.index >= routing.steps.length
  if (final) {
    routing.complete = true
    routing.completedSteps = routing.steps
    routing.steps = []
  }
  await ctx.model.work_items.update({
    where: { id: work.id, society: ctx.slug },
    data: { routing, approval: !final, ...(final ? { escalated: false, assigned_to: null } : {}) },
  })
  if (!final) {
    await updateCase(ctx, item, {}, 'Approved by ' + steps.join(' and '))
    await sync(ctx.db, ctx.society)
  }
  return final
}

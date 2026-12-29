import { randomUUID } from 'node:crypto'
import { check, line } from '../validation.mjs'
import { deny, key, number } from '../access/core.mjs'
import { shift } from '../dashboard/options.mjs'
import { sync } from '../org/sync.mjs'
import { levels } from '../org/options.mjs'
import { createCase, updateCase, review, configure, resetReview } from '../cases/core.mjs'
import { builtIns, money, names, checkedDocuments } from './catalog.mjs'
import { noDues } from './clearance.mjs'

const catalog = (ctx) => ctx.config.types || builtIns
function list(a, max = 12) {
  check(Array.isArray(a) && a.length <= max, 'Check the number of requirements.')
  const values = a.map((s) => line(s, 'Requirement', 70))
  check(
    new Set(values.map((v) => v.toLowerCase())).size === values.length,
    'Remove duplicate requirements.',
  )
  return values
}
const departments = (ctx) => ctx.org?.teams.filter((t) => t.state === 'Active').map((t) => t.name) || []
const restricted = (ctx) => ctx.resident && ctx.actor.kind !== 'owner'
async function saveType(ctx, b) {
  deny(ctx.rights.configure)
  const types = catalog(ctx)
  const old = types.find((t) => t.id === b.type)
  check(!b.type || old, 'Type unavailable.', 404)
  const id = old?.id || randomUUID()
  const name = Object.hasOwn(names, id) ? names[id] : line(b.name, 'Certificate name', 70)
  check(
    !types.some((t) => t.id !== id && t.name.toLowerCase() === name.toLowerCase()),
    'This certificate name is already taken.',
    409,
  )
  check(
    typeof b.active === 'boolean' && typeof b.pending === 'boolean',
    'Choose how to publish these rules.',
  )
  const clearance = list(b.departments, 25)
  check(
    clearance.every((d) => departments(ctx).includes(d)),
    'Choose active departments.',
  )
  const steps = list(b.steps, 3)
  check(
    steps.every((s) => levels.includes(s)),
    'Choose available approval steps.',
  )
  const rules = {
    id,
    name,
    active: b.active,
    fee: number(b.fee, 0, 2147483647),
    days: number(b.days, 1, 3650),
    documents: list(b.documents, 5),
    departments: clearance,
    steps: levels.filter((s) => steps.includes(s)),
  }
  await configure(ctx, { types: old ? types.map((t) => (t.id === id ? rules : t)) : [...types, rules] })
  let count = 0
  if (b.pending)
    for (const item of ctx.items.filter((i) => i.data.type === id && !i.closed_at)) {
      await resetReview({ ...ctx, org: null }, item, rules.steps)
      if (item.title !== rules.name)
        await ctx.model.work_items.updateMany({
          where: { society: ctx.slug, case_id: item.id, resolved_at: null },
          data: { title: rules.name + ' · ' + item.reference },
        })
      await updateCase(
        ctx,
        item,
        {
          title: rules.name,
          data: { ...item.data, rules, cleared: [], verified: false },
          status: 'Pending',
        },
        'Updated requirements applied. Review restarted.',
      )
      count++
    }
  if (count && ctx.org) await sync(ctx.db, ctx.society)
  return { count }
}

async function residents(ctx) {
  if (ctx.resident) return []
  const links = await ctx.model.access_links.findMany({
    where: { society: ctx.slug, state: 'active' },
    select: { property: true, person: true, portion: true },
  })
  const people = new Map(ctx.people.filter((p) => p.status === 'active').map((p) => [p.id, p]))
  return links.filter((l) => people.has(l.person)).map((l) => ({ ...l, name: people.get(l.person).name }))
}
async function transfers(ctx) {
  if (restricted(ctx) || !(ctx.resident ? ctx.society.modules['10'] === 'Enabled' : ctx.allowed('10')))
    return []
  return ctx.model.service_cases.findMany({
    where: {
      society: ctx.slug,
      module: '10',
      closed_at: null,
      ...(ctx.resident ? { applicant: ctx.actor.id } : {}),
    },
    select: { id: true, reference: true, property: true, file_id: true, applicant: true },
  })
}
async function handovers(ctx) {
  if (restricted(ctx)) return []
  const cases = await ctx.model.service_cases.findMany({
    where: {
      society: ctx.slug,
      module: '09',
      issued: { not: null },
      revoked_at: null,
      property: { in: ctx.properties.map((p) => p.id) },
    },
    select: { property: true, reference: true },
  })
  return cases
}
export async function listing(ctx) {
  return {
    types: catalog(ctx).filter(
      (t) => !ctx.resident || (t.active && (!restricted(ctx) || t.id === 'residence')),
    ),
    departments: ctx.rights.configure ? departments(ctx) : [],
    residents: await residents(ctx),
    transfers: await transfers(ctx),
    handovers: await handovers(ctx),
  }
}

async function subject(ctx, type, property, file, who) {
  check(Boolean(property) !== Boolean(file), 'Choose a property or a booking file.')
  const p = property ? ctx.properties.find((p) => p.id === key(property)) : null
  const f = file ? ctx.files.find((f) => f.id === key(file)) : null
  check(p || (f && type === 'NDC'), 'Choose a current property or a booked file.', 409)
  const asset = p || f
  const applicant = ctx.resident ? ctx.actor.id : who || asset.holder
  let portion = null
  if (applicant !== asset.holder) {
    deny(type === 'residence' && !!p)
    const link = await ctx.model.access_links.findFirst({
      where: { society: ctx.slug, property: p.id, person: key(applicant), state: 'active' },
    })
    deny(link)
    portion = link.portion
  }
  const person = ctx.find(key(applicant))
  check(person.status !== 'deceased', 'Select a living applicant.')
  const handover =
    type === 'possession' ? (await handovers(ctx)).find((h) => h.property === p.id)?.reference : null
  if (type === 'possession')
    check(handover, 'Complete physical handover before applying for this certificate.', 409)
  return { asset, applicant, person, portion, handover }
}
async function apply(ctx, b) {
  deny(ctx.rights.create)
  const rules = catalog(ctx).find((t) => t.id === b.type && t.active)
  check(rules, 'Choose an active certificate type.')
  const type = rules.id
  deny(!restricted(ctx) || type === 'residence')
  const transfer = b.transfer ? (await transfers(ctx)).find((t) => t.id === key(b.transfer)) : null
  check(!b.transfer || (type === 'NDC' && transfer), 'Choose an open transfer for this NDC.')
  const property = b.property || transfer?.property || null,
    file_id = b.file || b.file_id || transfer?.file_id || null
  const { applicant, portion, handover } = await subject(ctx, type, property, file_id, b.applicant)
  if (transfer)
    check(
      transfer.applicant === applicant && transfer.property === property && transfer.file_id === file_id,
      'The transfer does not match this property, file or owner.',
    )
  const purpose = b.purpose || type === 'NOC' ? line(b.purpose, 'Purpose', 200) : ''
  const documents = b.documents || []
  check(
    Array.isArray(documents) && rules.documents.every((d) => documents.some((x) => x?.label === d)),
    'Attach each required document and assign its label.',
  )
  const data = {
    type,
    rules,
    portion,
    handover,
    purpose,
    transfer: transfer?.id || null,
    transferRef: transfer?.reference || null,
    receipts: [],
    verified: false,
    cleared: [],
  }
  const item = await createCase(
    ctx,
    { title: rules.name, property, file_id, applicant, status: 'Pending', data },
    documents,
  )
  return { id: item.id }
}
function ready(item) {
  const d = item.data
  check(
    d.rules.documents.every((label) => item.documents.some((doc) => doc.label === label)) &&
      (!d.rules.documents.length || checkedDocuments(item)),
    'Verify all required documents first.',
  )
  check(
    d.rules.departments.every((dept) => d.cleared.includes(dept)),
    'Complete all departmental clearances.',
  )
  check(!remaining(d), 'Reconcile the application fee with the current requirements.')
}
async function issue(ctx, item, b) {
  ready(item)
  const { type, purpose, rules, transfer } = item.data
  const { asset, person, applicant, portion, handover } = await subject(
    ctx,
    type,
    item.property,
    item.file_id,
    item.applicant,
  )
  check(
    item.applicant === applicant && item.data.portion === portion,
    'Review the current resident and property before approving.',
    409,
  )
  if (type === 'NDC') {
    if (transfer) {
      const linked = await ctx.model.service_cases.findFirst({
        where: {
          id: transfer,
          module: '10',
          society: ctx.slug,
          applicant,
          property: item.property,
          file_id: item.file_id,
          closed_at: null,
        },
      })
      check(linked, 'The linked transfer is no longer open for this applicant.', 409)
    }
    await noDues(ctx, item.property, item.file_id)
  }
  if (!(await review(ctx, item, true, b.reason))) return { id: item.id, intermediate: true }
  const lines = [
    ['Issued to', person.name],
    [item.property ? 'Property' : 'Booking file', asset.registry_ref || asset.reference],
  ]
  if (item.property) lines.push(['Address', asset.address])
  if (portion) lines.push(['Portion', portion])
  if (item.data.transferRef) lines.push(['Transfer', item.data.transferRef])
  if (purpose) lines.push(['Purpose', purpose])
  if (handover) lines.push(['Possession letter', handover])
  if (type === 'ownership')
    for (const [id, share] of Object.entries(asset.shares))
      lines.push(['Registered share', ctx.find(id).name + ' · ' + share / 100 + '%'])
  const bodies = {
    NDC: 'The society confirms that the property charges and installments due on the issue date have been cleared. Future installments remain payable.',
    NOC: 'The society has no objection to the stated purpose, subject to applicable conditions.',
    ownership: 'The society confirms the ownership shares recorded in its register on the issue date.',
    residence: 'The applicant is a registered resident at the address shown.',
    possession:
      'The society confirms that physical handover was recorded under the referenced possession letter.',
  }
  const letter = {
    title: rules.name,
    lines,
    body: bodies[type] || 'The society certifies the details recorded below for the stated purpose.',
  }
  await updateCase(
    ctx,
    item,
    { status: 'Issued', issued: ctx.day, expires: shift(ctx.day, rules.days - 1), letter, close: true },
    'Certificate issued',
  )
  return { id: item.id }
}
function remaining(d) {
  return d.rules.fee - d.receipts.reduce((sum, r) => sum + r.amount, 0)
}
export async function command(ctx, b) {
  if (b.op === 'type') return saveType(ctx, b)
  if (b.op === 'apply') return apply(ctx, b)
  deny(!ctx.resident)
  const item = ctx.get(b.id)
  const id = item.id,
    d = item.data
  if (b.op === 'revoke') {
    deny(ctx.rights.reject)
    check(item.issued && !item.revoked_at, 'Select an issued certificate.', 409)
    const reason = line(b.reason, 'Reason', 200)
    await updateCase(
      ctx,
      item,
      { revoked: true, status: 'Revoked', data: { ...d, reason } },
      'Certificate revoked · ' + reason,
    )
    return { id }
  }
  check(!item.closed_at, 'This application is closed.', 409)
  if (b.op === 'reject') {
    deny(ctx.rights.reject)
    const reason = line(b.reason, 'Reason', 200)
    await review(ctx, item, false, reason)
    await updateCase(
      ctx,
      item,
      { close: true, status: 'Rejected', data: { ...d, reason } },
      'Rejected · ' + reason,
    )
    return { id }
  }
  if (b.op === 'approve') {
    deny(ctx.rights.approve)
    return issue(ctx, item, b)
  }
  deny(ctx.rights.edit)
  if (b.op === 'verify') {
    check(
      !checkedDocuments(item) &&
        d.rules.documents.length &&
        d.rules.documents.every((label) => item.documents.some((doc) => doc.label === label)),
      'Check that each supporting document is present.',
    )
    await updateCase(
      ctx,
      item,
      { data: { ...d, verified: item.documents.map((doc) => doc.id) } },
      'Documents verified',
    )
  } else if (b.op === 'clear') {
    const dept = b.department
    check(
      d.rules.departments.includes(dept) && !d.cleared.includes(dept),
      'Choose a pending departmental clearance.',
    )
    await updateCase(
      ctx,
      item,
      { data: { ...d, cleared: [...d.cleared, dept] } },
      'Clearance recorded · ' + dept + ' · ' + line(b.reference, 'Clearance reference', 80),
    )
  } else if (b.op === 'receipt') {
    const amount = remaining(d)
    check(amount !== 0 && b.amount === amount, 'Confirm the amount due or refund required.', 409)
    const ref = line(b.reference, 'Receipt reference', 80)
    check(
      !ctx.items.some((i) => i.data.receipts?.some((r) => r.reference.toLowerCase() === ref.toLowerCase())),
      'That receipt is already recorded.',
      409,
    )
    const receipt = { reference: ref, amount, date: ctx.day }
    await updateCase(
      ctx,
      item,
      { data: { ...d, receipts: [...d.receipts, receipt] } },
      (amount > 0 ? 'Fee received' : 'Fee refunded') + ' · ' + money(Math.abs(amount)) + ' · ' + ref,
    )
  } else check(false, 'Unknown certificate action.')
  return { id }
}

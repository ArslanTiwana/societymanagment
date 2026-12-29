import { check, line } from '../validation.mjs'
import { key, deny, dateOnly, number } from '../access/core.mjs'
import { transfer } from '../access/housing.mjs'
import { createCase, updateCase, review, configure, resetReview } from '../cases/core.mjs'
import { assertNdc } from '../certificates/clearance.mjs'
import { kinds, allocate, sameTitle, memberName, pct, rulesFor } from './title.mjs'

const iso = (d) => d.toISOString().slice(0, 10)
function label(ctx, id) {
  const p = ctx.find(key(id))
  check(p.kind === 'owner', 'Select a registered member.')
  return memberName(p)
}
function titleOf(ctx, kind, id) {
  const file = kind === 'File'
  const target = (file ? ctx.files : ctx.properties).find((p) => p.id === key(id))
  check(target, file ? 'Choose an unallotted booking file.' : 'Choose a current property.', 409)
  const holder = target.holder
  if (ctx.resident)
    deny(
      ctx.society.modules[file ? '08' : '06'] === 'Enabled' &&
        ctx.actor.kind === 'owner' &&
        ctx.actor.id === holder &&
        kind !== 'Inheritance',
    )
  else deny(ctx.allowed(file ? '08' : '06') && ctx.allowed('07'))
  return {
    holder,
    shares: file ? { [holder]: 10000 } : target.shares,
    address: file ? target.reference : target.registry_ref + ' · ' + target.address,
  }
}
function parties(ctx, kind, title, b) {
  check(Array.isArray(b.recipients) && b.recipients.length > 0, 'Select the incoming members.')
  const recipients = b.recipients.map((r) => ({ id: key(r?.id), share: r.share }))
  const from = kind === 'Sale' || kind === 'File' ? title.holder : key(b.from)
  const result = allocate(title, kind, from, recipients)
  const deceased = (id) => ctx.find(id).status === 'deceased'
  if (kind === 'Inheritance') {
    check(deceased(from), 'Record the member’s death in Accounts before opening inheritance.')
  } else
    check(!Object.keys(title.shares).some(deceased), 'Resolve inheritance before transferring this title.')
  for (const r of recipients) {
    check(ctx.find(r.id).kind === 'owner' && !deceased(r.id), 'Select living members as recipients.')
  }
  const holder = key(b.holder)
  check(result[holder] && !deceased(holder), 'Select a living primary owner with a resulting share.')
  const names = Object.fromEntries(
    [...new Set([...Object.keys(title.shares), ...Object.keys(result)])].map((id) => [id, label(ctx, id)]),
  )
  return { from, recipients, before: title, after: { holder, shares: result }, names }
}
function verifyTitle(ctx, item) {
  const { kind, before, after, from, recipients } = item.data
  const title = titleOf(ctx, kind, item.file_id || item.property)
  check(
    sameTitle(title, before) && title.address === before.address,
    'Ownership or address changed. Reject and reopen the application.',
    409,
  )
  const validated = parties(ctx, kind, title, { holder: after.holder, from, recipients })
  check(sameTitle(validated.after, after), 'Review the proposed shares again.', 409)
}
export async function listing(ctx) {
  if (ctx.resident)
    return {
      config: ctx.config,
      canFile: ctx.society.modules['08'] === 'Enabled',
      canProperty: ctx.society.modules['06'] === 'Enabled',
    }
  const ndcs = ctx.allowed('11')
    ? await ctx.model.service_cases.findMany({
        where: {
          society: ctx.slug,
          module: '11',
          status: 'Issued',
          revoked_at: null,
          expires: { gte: new Date(ctx.day) },
          issued: { not: null },
        },
        select: { id: true, reference: true, expires: true, data: true },
      })
    : []
  return {
    ndcs: ndcs
      .filter((x) => x.data.type === 'NDC' && x.data.transfer)
      .map((x) => ({
        id: x.id,
        reference: x.reference,
        expires: iso(x.expires),
        transfer: x.data.transfer,
      })),
    canNdc: ctx.allowed('11'),
    requestNdc: ctx.allowed('11', 'Create'),
    registerFile: ctx.allowed('08', 'Edit') && ctx.allowed('07'),
    registerProperty: ctx.allowed('06') && ctx.allowed('07', 'Edit'),
    canFile: ctx.allowed('08') && ctx.allowed('07'),
    canProperty: ctx.allowed('06') && ctx.allowed('07'),
  }
}
async function settings(ctx, b) {
  deny(ctx.rights.configure)
  const rules = {}
  for (const kind of kinds) {
    const r = b.rules?.[kind]
    const fee = number(r?.fee, 0, 2147483647)
    check(
      Array.isArray(r.documents) && r.documents.length > 0 && r.documents.length <= 20,
      'Specify 1–20 required documents for each type.',
    )
    const documents = r.documents.map((d) => line(d, 'Document name', 90))
    check(
      new Set(documents.map((x) => x.toLowerCase())).size === documents.length,
      'Remove duplicate document labels.',
    )
    rules[kind] = { fee, documents }
  }
  check(typeof b.pending === 'boolean', 'Choose which applications use these rules.')
  await configure(ctx, { rules })
  let count = 0
  if (b.pending)
    for (const item of ctx.items.filter((i) => !i.closed_at)) {
      const current = item.data
      const policy = rules[current.kind]
      if (
        policy.fee === current.rules.fee &&
        JSON.stringify(policy.documents) === JSON.stringify(current.rules.documents)
      )
        continue
      const { deed, appointment, verifiedBy, ...previous } = current
      await resetReview(ctx, item)
      await updateCase(
        ctx,
        item,
        { status: current.after ? 'Verification' : 'Parties', data: { ...previous, rules: policy } },
        'Requirements changed. Review restarted.',
      )
      count++
    }
  return { count }
}
async function apply(ctx, b) {
  deny(ctx.rights.create)
  const kind = b.kind
  check(kinds.includes(kind), 'Select a transfer type.')
  const property = kind === 'File' ? null : key(b.property)
  const file_id = property ? null : key(b.file)
  const title = titleOf(ctx, kind, file_id || property)
  if (kind !== 'Inheritance')
    check(
      !Object.keys(title.shares).some((id) => ctx.find(id).status === 'deceased'),
      'Resolve pending inheritance first.',
    )
  const pending = await ctx.model.service_cases.findFirst({
    where: { society: ctx.slug, module: '10', property, file_id, closed_at: null },
    select: { id: true },
  })
  check(!pending, 'This title already has an open transfer application.', 409)
  const data = {
    kind,
    rules: rulesFor(ctx.config, kind),
    ...(ctx.resident
      ? { proposal: line(b.proposal, 'Proposed transfer', 360) }
      : parties(ctx, kind, title, b)),
  }
  const item = await createCase(
    ctx,
    {
      title: kind + ' · ' + title.address,
      property,
      file_id,
      applicant: title.holder,
      status: ctx.resident ? 'Parties' : 'Verification',
      data,
    },
    b.documents,
  )
  return { id: item.id }
}
function payment(ctx, item, b) {
  const amount = item.data.rules.fee
  const difference = amount - (item.data.fee?.amount || 0)
  if (!difference) return item.data.fee || null
  const reference = line(b.receipt, 'Fee receipt', 70),
    paidOn = dateOnly(b.paidOn)
  check(paidOn <= ctx.day, 'Use the actual fee payment date.')
  check(
    !ctx.items.some((x) =>
      x.data.fee?.entries?.some((e) => e.reference.toLowerCase() === reference.toLowerCase()),
    ),
    'This fee receipt is already recorded.',
    409,
  )
  return {
    amount,
    reference,
    paidOn,
    entries: [...(item.data.fee?.entries || []), { amount: difference, reference, paidOn }],
  }
}
function appointment(ctx, b) {
  const day = dateOnly(b.day)
  check(day >= ctx.day, 'Choose today or a later day for the appointment.')
  check(
    typeof b.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time),
    'Choose an appointment time.',
  )
  return { day, time: b.time, location: line(b.location, 'Appointment location', 100) }
}
async function bindNdc(ctx, item, b) {
  deny(ctx.allowed('11'))
  const ndc = await assertNdc(ctx, item, b.ndc)
  return { ndc: ndc.id, ndcRef: ndc.reference }
}
async function carryApplications(ctx, item) {
  const { model, slug: society } = ctx
  const { before, after } = item.data
  if (before.holder === after.holder) return
  const applications = await model.service_cases.findMany({
    where: {
      society,
      applicant: before.holder,
      closed_at: null,
      property: item.property,
      file_id: item.file_id,
      module: { not: '10' },
    },
  })
  for (const app of applications) {
    // Personal proof-of-residence requests stay with their original applicant.
    if (app.module === '11' && String(app.data.type).toLowerCase() === 'residence') continue
    const data = { ...app.data }
    const invalidate = app.module === '09' && !!app.data.clearance
    if (invalidate) data.clearance = null
    await model.service_cases.update({
      where: { id: app.id, society },
      data: {
        applicant: after.holder,
        ...(invalidate ? { status: 'Clearance' } : {}),
        data,
        history: [
          ...app.history,
          {
            at: new Date().toISOString(),
            actor: ctx.actor.login,
            event: 'Applicant updated after ' + item.reference,
          },
        ],
      },
    })
  }
}
async function post(ctx, item, b) {
  const { slug: society, model, day } = ctx
  const { kind, after, before, names, ndcRef, appointment: slot, fee } = item.data
  check(b.confirmed === true, 'Confirm the signed transfer before posting.')
  if (slot)
    check(
      new Date(slot.day + 'T' + slot.time + ':00+05:00') <= new Date(),
      'Wait until the scheduled appointment before completing the transfer.',
      409,
    )
  if (item.file_id) {
    deny(ctx.allowed('08', 'Edit'))
    const where = { id: item.file_id, society, status: 'Booked', holder: before.holder }
    const result = await model.booking_files.updateMany({ where, data: { holder: after.holder } })
    check(result.count === 1, 'This file is no longer transferable.', 409)
    await model.booking_holders.create({
      data: {
        society,
        file_id: item.file_id,
        holder: after.holder,
        since: new Date(day),
        reference: item.reference,
      },
    })
    await model.booking_events.create({
      data: {
        society,
        file_id: item.file_id,
        event: 'File transferred',
        snapshot: { actor: ctx.actor.login, holder: after.holder, since: day, reference: item.reference },
      },
    })
  } else {
    deny(ctx.allowed('07', 'Edit'))
    await transfer(
      ctx,
      { op: 'transfer', property: item.property, mode: kind.toLowerCase(), holder: after.holder },
      after,
    )
    await model.land_settings.updateMany({ where: { society }, data: { version: { increment: 1 } } })
  }
  await carryApplications(ctx, item)
  const ownership = (t) =>
    Object.entries(t.shares)
      .map(([id, share]) => names[id] + ' (' + pct(share) + ')')
      .join(', ')
  const lines = [
    ['Transfer type', kind],
    [item.file_id ? 'Booking file' : 'Property', before.address],
    ['Previous title', ownership(before)],
    ['Resulting title', ownership(after)],
    ['Primary holder', names[after.holder]],
    ['Documents', item.data.deed],
  ]
  if (ndcRef) lines.push(['NDC', ndcRef])
  if (fee) lines.push(['Fee receipt', fee.reference + ' · Rs ' + fee.amount.toLocaleString('en-PK')])
  await updateCase(
    ctx,
    item,
    {
      status: 'Completed',
      close: true,
      issued: day,
      letter: {
        title: kind + ' transfer letter',
        lines,
        body: 'The society has recorded the following change of ownership in its register.',
      },
    },
    'Transfer completed and letter issued',
  )
}
export async function command(ctx, b) {
  if (b.op === 'apply') return apply(ctx, b)
  deny(!ctx.resident)
  if (b.op === 'configure') return settings(ctx, b)
  const item = ctx.get(b.id)
  const { id, data, status } = item
  check(!item.closed_at, 'This case is closed.', 409)
  if (b.op === 'reject') {
    deny(ctx.rights.reject)
    const reason = line(b.reason, 'Reason', 200)
    await review(ctx, item, false, reason)
    await updateCase(
      ctx,
      item,
      { status: 'Rejected', close: true, data: { ...data, reason } },
      'Rejected · ' + reason,
    )
    return { id }
  }
  if (b.op === 'parties') {
    deny(ctx.rights.edit)
    check(status === 'Parties', 'The parties are already recorded.', 409)
    const title = titleOf(ctx, data.kind, item.property || item.file_id)
    check(title.holder === item.applicant, 'The applicant is no longer the primary holder.', 409)
    await updateCase(
      ctx,
      item,
      { status: 'Verification', data: { ...data, ...parties(ctx, data.kind, title, b) } },
      'Transfer parties recorded',
    )
    return { id }
  }
  check(data.after, 'Record the parties first.')
  verifyTitle(ctx, item)
  const inheritance = data.kind === 'Inheritance'
  if (b.op === 'verify') {
    deny(ctx.rights.edit)
    check(status === 'Verification', 'Review the current stage.', 409)
    check(
      b.verified === true &&
        Array.isArray(b.checked) &&
        data.rules.documents.every((d) => b.checked.includes(d)),
      'Verify each document and party before continuing.',
    )
    check(
      data.rules.documents.every(
        (d) => item.documents.some((doc) => doc.label === d) || b.originals === true,
      ),
      'Upload each document or verify the originals in the office.',
    )
    const deed = line(b.deed, inheritance ? 'Succession reference' : 'Document reference', 100)
    const fee = payment(ctx, item, b)
    await updateCase(
      ctx,
      item,
      {
        status: inheritance ? 'Approval' : 'Appointment',
        data: { ...data, deed, fee, verifiedBy: ctx.actor.login, originals: b.originals === true },
      },
      'Documents and parties verified' + (fee ? ' · Receipt ' + fee.reference : ''),
    )
  } else if (b.op === 'schedule') {
    deny(ctx.rights.edit)
    check(
      status === 'Appointment' ||
        (status === 'Approval' && !inheritance && (item.review?.position || 1) === 1),
      'Scheduling unavailable.',
      409,
    )
    const ndc = await bindNdc(ctx, item, b)
    const slot = appointment(ctx, b)
    await updateCase(
      ctx,
      item,
      { status: 'Approval', data: { ...data, ...ndc, appointment: slot } },
      'Appointment set for ' + slot.day + ' · ' + slot.time + ' PKT',
    )
  } else if (b.op === 'renew') {
    deny(ctx.rights.edit)
    check(!inheritance && ['Approval', 'Approved'].includes(status), 'No NDC renewal required.', 409)
    const ndc = await bindNdc(ctx, item, b)
    check(data.ndc !== ndc.ndc, 'Select the replacement NDC.')
    await updateCase(ctx, item, { data: { ...data, ...ndc } }, 'Replacement NDC · ' + ndc.ndcRef)
  } else if (['approve', 'complete'].includes(b.op)) {
    deny(ctx.rights.approve)
    check(status === (b.op === 'approve' ? 'Approval' : 'Approved'), 'Review the current stage.', 409)
    if (!inheritance) await bindNdc(ctx, item, data)
    if (b.op === 'approve') {
      if (!(await review(ctx, item, true, 'Transfer approved'))) return { id, intermediate: true }
      await updateCase(ctx, item, { status: 'Approved' }, 'Approved for registration')
    } else await post(ctx, item, b)
  } else check(false, 'Unknown transfer operation.')
  return { id }
}

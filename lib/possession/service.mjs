import { check, line } from '../validation.mjs'
import { dateOnly, deny, number, key } from '../access/core.mjs'
import { createCase, updateCase, review, configure } from '../cases/core.mjs'
import { clearance } from '../certificates/clearance.mjs'
import { balanceFor } from '../bookings/terms.mjs'
import { shift } from '../dashboard/options.mjs'
import { compareArea, blockers, units, propertyChecks, fileChecks, maxRupees } from './area.mjs'

function strings(list) {
  check(Array.isArray(list) && list.length <= 8, 'Use up to eight entries in each list.')
  const values = list.map((s) => line(s, 'Entry', 70))
  check(new Set(values.map((s) => s.toLowerCase())).size === values.length, 'Remove duplicate entries.')
  return values
}
function rules(ctx) {
  const fee = ctx.society.rules.charges.find((c) => c.name.toLowerCase() === 'possession application')
  return {
    unit: 'sq ft',
    chargeRate: 0,
    refundRate: 0,
    fee: fee?.amount || 0,
    days: fee?.days || 15,
    bills: propertyChecks[0],
    file: fileChecks[0],
    documents: [],
    conditions: ['Original allotment record verified'],
    ...ctx.config,
  }
}
async function publish(ctx, b) {
  deny(ctx.rights.configure)
  const r = b.rules
  check(
    r && units.includes(r.unit) && propertyChecks.includes(r.bills) && fileChecks.includes(r.file),
    'Choose valid clearance rules.',
  )
  check(['future', 'pending'].includes(b.policy), 'Choose how to apply this change.')
  const next = {
    unit: r.unit,
    chargeRate: number(r.chargeRate, 0, maxRupees),
    refundRate: number(r.refundRate, 0, maxRupees),
    fee: number(r.fee, 0, maxRupees),
    days: number(r.days, 1, 3650),
    bills: r.bills,
    file: r.file,
    documents: strings(r.documents),
    conditions: strings(r.conditions),
  }
  await configure(ctx, next)
  if (b.policy === 'pending')
    for (const item of ctx.items) {
      if (item.closed_at) continue
      const data = { ...item.data, rules: { ...next } }
      // Charged fees and posted adjustments are immutable. An unposted change
      // to the rate or area unit must be surveyed or approved again.
      if (data.approved) data.rules.fee = item.data.rules.fee
      let status = item.status
      if (data.clearance) {
        data.clearance = null
        status = 'Clearance'
      }
      const m = data.measurement
      if (m && !data.posting) {
        if (m.unit !== next.unit) {
          data.previous = [...(data.previous || []), m]
          data.measurement = null
          status = 'Revision required'
        } else {
          const adjustment = compareArea(m, next)
          if (adjustment.rate !== m.rate) {
            data.previous = [...(data.previous || []), m]
            data.measurement = { ...adjustment, date: m.date, surveyor: m.surveyor }
            if (status !== 'Revision required')
              status = adjustment.amount ? 'Adjustment review' : 'Clearance'
          }
        }
      }
      await updateCase(ctx, item, { status, data }, 'Updated possession requirements')
    }
  return { configured: true }
}
const eligible = (p) => !p.inheritance && !['Road', 'Park', 'Public space'].includes(p.facts.type)
function eligibleProperty(ctx, id) {
  const p = ctx.properties.find((p) => p.id === key(id))
  check(p && eligible(p), 'Select an active property with no pending inheritance.')
  const owner = ctx.find(p.holder)
  check(owner.kind === 'owner' && owner.status !== 'deceased', 'Select a property with an eligible owner.')
  return p
}
async function apply(ctx, b) {
  deny(ctx.rights.create)
  const p = eligibleProperty(ctx, b.property)
  if (ctx.resident) deny(ctx.actor.kind === 'owner' && p.holder === ctx.actor.id)
  const exists = await ctx.model.service_cases.findFirst({
    where: {
      society: ctx.slug,
      module: '09',
      property: p.id,
      OR: [{ closed_at: null }, { issued: { not: null } }],
    },
    select: { id: true },
  })
  check(!exists, 'An application or handover already exists for this property.', 409)
  const allotment = await ctx.model.booking_allotments.findUnique({
    where: { society_property: { society: ctx.slug, property: p.id } },
  })
  const allotmentRef = allotment?.letter || line(b.allotment, 'Allotment reference', 80)
  const policy = rules(ctx)
  check(
    policy.documents.every(
      (d) => Array.isArray(b.documents) && b.documents.some((doc) => doc?.label === d),
    ),
    'Upload each required document.',
  )
  const data = {
    allotment: allotmentRef,
    rules: policy,
    start: ctx.day,
    note: b.note ? line(b.note, 'Note', 250) : '',
  }
  const item = await createCase(
    ctx,
    {
      applicant: p.holder,
      property: p.id,
      title: 'Possession · ' + p.registry_ref,
      status: 'Pending',
      data,
    },
    b.documents,
  )
  await ctx.model.access_properties.update({
    where: { id: p.id, society: ctx.slug },
    data: { facts: { ...p.facts, awaiting: true } },
  })
  return { id: item.id }
}
function limit(ctx) {
  if (ctx.actor.super) return maxRupees
  const id = ctx.actor.id
  const limits = [ctx.org?.staff[id]?.limit || 0]
  for (const team of ctx.org?.teams || [])
    if (team.cover?.started && team.cover.id === id) limits.push(ctx.org.staff[team.head]?.limit || 0)
  return Math.max(...limits)
}
function state(item, totals, bills) {
  const { rules: r, feeBill, posting } = item.data
  const values = blockers(r, totals)
  const due = (id) => (id ? (bills.get(id) ?? null) : 0)
  const fee = due(feeBill),
    adjustment = due(posting?.bill)
  const missing = r.documents.filter((d) => !item.documents.some((doc) => doc.label === d))
  return {
    ...values,
    fee,
    adjustment,
    missing,
    clear: !values.property && !values.file && fee === 0 && adjustment === 0 && !missing.length,
  }
}
export async function listing(ctx) {
  const open = ctx.items.filter((i) => !i.closed_at)
  const ids = [...new Set(open.map((i) => i.property))]
  const balances = new Map(ids.map((id) => [id, { balance: 0, arrears: 0, fileDue: 0, fileBalance: 0 }]))
  const bills = new Map()
  const booked = new Map()
  const byId = {}
  const society = ctx.slug
  const registrations = await ctx.model.booking_allotments.findMany({
    where: { society, property: { in: ctx.properties.map((p) => p.id) } },
    select: { property: true, letter: true, file_id: true },
  })
  for (const a of registrations) {
    byId[a.property] = a.letter
    if (balances.has(a.property)) booked.set(a.file_id, a.property)
  }
  if (ids.length) {
    const charges = await ctx.model.resident_records.findMany({
      where: { society, property: { in: ids }, kind: 'Bill' },
      select: { id: true, property: true, charge: true, paid: true, due_at: true },
    })
    const local = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Karachi' })
    for (const b of charges) {
      const t = balances.get(b.property),
        amount = b.charge - b.paid
      bills.set(b.id, amount)
      t.balance += amount
      if (b.due_at && local.format(b.due_at) < ctx.day) t.arrears += amount
    }
    if (booked.size) {
      const files = await ctx.model.booking_files.findMany({
        where: { society, id: { in: [...booked.keys()] } },
        select: {
          id: true,
          plan: true,
          schedule: true,
          booking_payments: { select: { paid_on: true, amount: true, installment: true } },
        },
      })
      for (const f of files) {
        const payment = f.booking_payments.map((p) => ({
          index: p.installment,
          amount: p.amount,
          paidOn: p.paid_on.toISOString().slice(0, 10),
        }))
        const totals = balanceFor(f.plan, f.schedule, payment, ctx.day)
        Object.assign(balances.get(booked.get(f.id)), { fileDue: totals.due, fileBalance: totals.balance })
      }
    }
  }
  const ready = Object.fromEntries(open.map((i) => [i.id, state(i, balances.get(i.property), bills)]))
  const busy = new Set(ctx.items.filter((i) => !i.closed_at || i.issued).map((i) => i.property))
  if (ctx.resident) {
    // A former owner's handover blocks a duplicate without revealing that owner's letter.
    const previous = await ctx.model.service_cases.findMany({
      where: {
        society,
        module: '09',
        property: { in: ctx.properties.map((p) => p.id) },
        issued: { not: null },
      },
      select: { property: true },
    })
    for (const old of previous) busy.add(old.property)
    for (const item of ctx.items) {
      for (const part of ['approved', 'appointment', 'measurement', 'clearance', 'handover', 'posting']) {
        if (item.data[part]) delete item.data[part].officer
      }
      if (item.data.posting) {
        delete item.data.posting.expense
        delete item.data.posting.account
      }
      delete item.data.previous
    }
  }
  const available = ctx.properties
    .filter((p) => eligible(p) && !busy.has(p.id) && (!ctx.resident || p.holder === ctx.actor.id))
    .map((p) => p.id)
  return {
    policy: rules(ctx),
    allotments: byId,
    ready,
    available,
    appointments: ctx.society.features['09']?.booking !== false,
    adjustmentLimit: limit(ctx),
    canBill: !ctx.resident && ctx.allowed('20', 'Create'),
    canRefund: !ctx.resident && ctx.allowed('24', 'Create'),
  }
}
async function bill(ctx, item, amount, title) {
  deny(ctx.allowed('20', 'Create'))
  const due = shift(ctx.day, item.data.rules.days)
  const { id } = await ctx.model.resident_records.create({
    data: {
      society: ctx.slug,
      property: item.property,
      person: item.applicant,
      payer: item.applicant,
      title: title + ' · ' + item.reference,
      kind: 'Bill',
      principal: amount,
      penalty: 0,
      waived_penalty: 0,
      charge: amount,
      due_at: new Date(due + 'T23:59:59+05:00'),
    },
  })
  return id
}
function verifyDocuments(item) {
  check(
    item.data.rules.documents.every((d) => item.documents.some((x) => x.label === d)),
    'Add missing documents before continuing.',
    409,
  )
}
async function checkBalances(ctx, item) {
  const t = await clearance(ctx, item.property)
  const ids = [item.data.feeBill, item.data.posting?.bill].filter(Boolean)
  const bills = await ctx.model.resident_records.findMany({
    where: { society: ctx.slug, property: item.property, id: { in: ids }, kind: 'Bill' },
    select: { id: true, charge: true, paid: true },
  })
  const status = state(item, t, new Map(bills.map((b) => [b.id, b.charge - b.paid])))
  check(status.clear, 'Clear required dues and documents first. Pending payments must be verified.', 409)
}
export function letter(p, owner, data) {
  const m = data.measurement
  return {
    title: 'Possession letter',
    body: 'The society confirms physical handover of the following property after demarcation and clearance.',
    lines: [
      ['Property', p.registry_ref],
      ['Address', p.address],
      ['Owner', owner.name],
      ['Membership', owner.login],
      ['Allotment', data.allotment],
      ['Allotted area', m.allotted + ' ' + m.unit],
      ['Measured area', m.measured + ' ' + m.unit],
      ['Handover date', data.handover.date],
      ['Received by', data.handover.recipient],
      ['Handover record', data.handover.reference],
    ],
  }
}
export async function command(ctx, b) {
  if (b.op === 'configure') return publish(ctx, b)
  if (b.op === 'apply') return apply(ctx, b)
  deny(!ctx.resident)
  const item = ctx.get(b.id),
    { id, status } = item
  check(!item.closed_at, 'This application is closed.', 409)
  const p = eligibleProperty(ctx, item.property)
  check(item.applicant === p.holder, 'Review the holder before proceeding.', 409)
  const data = { ...item.data },
    r = data.rules,
    m = data.measurement
  const move = async (status, event, extra = {}) => {
    await updateCase(ctx, item, { status, data, ...extra }, event)
    return { id }
  }
  const allowed = (...states) =>
    check(states.includes(status), 'This action is unavailable at the current step.', 409)
  const officer = ctx.actor.login
  if (b.op === 'approve' || b.op === 'reject') {
    allowed('Pending')
    const approval = b.op === 'approve'
    if (approval) verifyDocuments(item)
    if (!(await review(ctx, item, approval, b.reason || 'Possession application')))
      return { id, intermediate: true }
    if (!approval) {
      data.reason = line(b.reason, 'Reason', 240)
      return move('Rejected', 'Application rejected', { close: true })
    }
    data.approved = { date: ctx.day, officer }
    if (r.fee) data.feeBill = await bill(ctx, item, r.fee, 'Possession application')
    return move('Approved', 'Application approved')
  }
  if (b.op === 'schedule') {
    deny(ctx.rights.edit && ctx.society.features['09']?.booking !== false)
    allowed('Approved', 'Scheduled', 'Revision required')
    const date = dateOnly(b.date)
    check(
      date >= ctx.day && typeof b.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time),
      'Choose today or a future appointment with a valid time.',
    )
    data.appointment = { date, time: b.time, place: line(b.place, 'Meeting point', 140), officer }
    return move('Scheduled', 'Demarcation scheduled for ' + date + ' ' + b.time)
  }
  if (b.op === 'measure') {
    deny(ctx.rights.edit)
    allowed(
      'Approved',
      'Scheduled',
      'Revision required',
      'Adjustment review',
      'Ready to post',
      'Clearance',
      'Ready for handover',
    )
    check(!data.posting, 'Posted adjustments cannot be changed.', 409)
    check(data.appointment || ctx.society.features['09']?.booking === false, 'Schedule demarcation first.')
    const date = dateOnly(b.date)
    check(
      date <= ctx.day && date >= (data.appointment?.date || data.approved.date),
      'Use a survey date on or after demarcation and no later than today.',
    )
    const result = compareArea(b, r)
    if (m) data.previous = [...(data.previous || []), m]
    data.measurement = { ...result, date, surveyor: line(b.surveyor, 'Surveyor', 90) }
    data.clearance = null
    return move(
      result.amount ? 'Adjustment review' : 'Clearance',
      'Survey recorded · ' +
        result.measured +
        ' ' +
        result.unit +
        ' · ' +
        result.kind +
        ' Rs ' +
        result.amount,
    )
  }
  if (b.op === 'approveAdjustment' || b.op === 'rejectAdjustment') {
    allowed('Adjustment review')
    const approve = b.op === 'approveAdjustment'
    deny(approve ? ctx.rights.approve && m.amount <= limit(ctx) : ctx.rights.reject)
    data.measurement = {
      ...m,
      decision: approve ? 'Approved' : 'Rejected',
      officer,
      dateDecided: ctx.day,
      note: approve ? '' : line(b.reason, 'Reason', 200),
    }
    return move(
      approve ? 'Ready to post' : 'Revision required',
      approve ? 'Adjustment approved' : 'Adjustment returned for a new survey',
    )
  }
  if (b.op === 'post') {
    deny(ctx.rights.edit)
    allowed('Ready to post')
    check(!data.posting && m?.decision === 'Approved', 'Approve the amount before posting.', 409)
    const posting = { date: ctx.day, officer }
    if (m.kind === 'Charge') {
      posting.bill = await bill(ctx, item, m.amount, 'Excess area')
    } else {
      deny(ctx.allowed('24', 'Create'))
      check(['Cash', 'Bank'].includes(b.account), 'Choose a refund account.')
      posting.reference = line(b.reference, 'Refund reference', 80)
      posting.account = b.account
      const expense = await ctx.model.financial_activity.create({
        data: {
          society: ctx.slug,
          effective: new Date(ctx.day),
          kind: 'Expense',
          description: 'Area refund · ' + item.reference + ' · ' + posting.reference,
          amount: m.amount,
          account: b.account,
          actor: officer,
        },
      })
      posting.expense = expense.id
    }
    data.posting = posting
    return move('Clearance', m.kind + ' posted · Rs ' + m.amount)
  }
  if (b.op === 'clear' || b.op === 'handover') {
    deny(ctx.rights.approve)
    allowed(b.op === 'clear' ? 'Clearance' : 'Ready for handover')
    check(m && (!m.amount || data.posting), 'Post the adjustment first.', 409)
    await checkBalances(ctx, item)
    if (b.op === 'clear') {
      check(
        Array.isArray(b.conditions) && r.conditions.every((c) => b.conditions.includes(c)),
        'Confirm every clearance requirement.',
      )
      data.clearance = { conditions: r.conditions, officer, date: ctx.day, owner: p.holder }
      return move('Ready for handover', 'Financial and administrative clearance confirmed')
    }
    check(
      data.clearance?.owner === p.holder && b.confirmed === true,
      'Confirm physical handover and clearance for the current owner.',
    )
    const date = dateOnly(b.date)
    check(
      date >= data.clearance.date && date <= ctx.day,
      'Use a handover date from clearance through today.',
    )
    data.handover = {
      date,
      recipient: line(b.recipient, 'Recipient', 90),
      reference: line(b.reference, 'Handover record', 80),
      officer,
    }
    await ctx.model.access_properties.update({
      where: { id: p.id, society: ctx.slug },
      data: { facts: { ...p.facts, awaiting: false } },
    })
    return move('Handed over', 'Physical handover completed', {
      issued: ctx.day,
      close: true,
      letter: letter(p, ctx.find(p.holder), data),
    })
  }
  check(false, 'Unknown possession action.')
}

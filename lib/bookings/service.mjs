import { transaction } from '../data.mjs'
import { context, deny, finishDepartures, key, dateOnly } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { today } from '../org/model.mjs'
import { approvalCount, rights as workflowRights, decision as advanceReview } from '../org/service.mjs'
import { sync } from '../org/sync.mjs'
import { check, line } from '../validation.mjs'
import { reference } from '../registry/model.mjs'
import { validateTerms, validateSchedule, balanceFor } from './terms.mjs'
import { allot, plots } from './allotment.mjs'

const iso = (date) => date.toISOString().slice(0, 10)
// Keep lookups sequential inside the transaction. A transaction has one pg connection.
// Read each relation in one batch even for societies with thousands of files.
async function readFiles({ model, slug: society }, id) {
  const where = id ? { society, file_id: id } : { society }
  const files = await model.booking_files.findMany({
    where: id ? { society, id } : { society },
    omit: id ? {} : { original: true },
    orderBy: [{ created_at: 'desc' }, { reference: 'asc' }],
  })
  const byId = new Map(
    files.map((f) => [
      f.id,
      Object.assign(f, { booking_holders: [], booking_payments: [], booking_allotments: null }),
    ]),
  )
  if (!files.length) return files
  const payments = await model.booking_payments.findMany({
    where,
    orderBy: [{ paid_on: 'asc' }, { created_at: 'asc' }],
    select: {
      file_id: true,
      installment: true,
      amount: true,
      paid_on: true,
      payer: !!id,
      reference: !!id,
      channel: !!id,
    },
  })
  for (const p of payments) byId.get(p.file_id).booking_payments.push(p)
  const holders = await model.booking_holders.findMany({
    where,
    orderBy: { id: 'asc' },
    select: { file_id: true, holder: true, since: !!id, reference: !!id },
  })
  for (const h of holders) byId.get(h.file_id).booking_holders.push(h)
  for (const a of await model.booking_allotments.findMany({ where }))
    byId.get(a.file_id).booking_allotments = a
  return files
}
const keyOf = (ref) => ref.trim().toLowerCase()
function rights({ actor, society }) {
  const enabled = (code) => society.modules[code] === 'Enabled' && can(actor, code + ':View')
  deny(enabled('08'))
  const grant = (action) => can(actor, '08:' + action)
  const registry = enabled('06'),
    membership = enabled('07')
  return {
    plan: grant('Edit'),
    create: membership && grant('Create'),
    edit: grant('Edit'),
    approve: grant('Approve'),
    reject: grant('Reject'),
    transfer: society.modules['10'] === 'Disabled' && membership && grant('Edit') && grant('Approve'),
    transferCase: enabled('10') && can(actor, '10:Create') && membership,
    pay: grant('Edit') && enabled('21') && can(actor, '21:Create'),
    allot: registry && grant('Approve') && can(actor, '06:Create'),
    export: grant('Export'),
    registry,
    membership,
  }
}
function owner(ctx, id) {
  const m = ctx.owners.get(key(id))
  check(m && m.status !== 'deceased', 'Select a living, approved member of this society.')
  return m
}
function paymentRows(f) {
  return f.booking_payments.map(({ installment, amount, paid_on, payer, reference, channel }) => ({
    index: installment,
    amount,
    paidOn: iso(paid_on),
    payer,
    reference,
    channel,
  }))
}
function details(ctx, f) {
  const payments = paymentRows(f),
    a = f.booking_allotments
  const { schedule } = balanceFor(f.plan, f.schedule, payments, ctx.day)
  return {
    schedule,
    original: f.original,
    payments,
    history: f.booking_holders.map(({ holder, since, reference }) => ({
      holder,
      since: iso(since),
      reference,
    })),
    allotment: a
      ? {
          ...a.snapshot,
          property: a.property,
          method: a.method,
          decision: a.decision,
          allotted: iso(a.allotted),
          letter: a.letter,
        }
      : null,
  }
}
async function listing(ctx) {
  const { model, slug: society, rights, day, rules } = ctx
  const plans = await model.booking_plans.findMany({ where: { society }, orderBy: { name: 'asc' } })
  const files = await readFiles(ctx)
  const reviews = new Map()
  if (ctx.org)
    for (const w of await model.work_items.findMany({
      where: { society, module: '08', booking_id: { not: null }, resolved_at: null },
    })) {
      const { index, steps } = w.routing
      if (!steps?.length) continue
      const permit = workflowRights(ctx, w)
      reviews.set(w.booking_id, {
        step: steps[index],
        position: index + 1,
        total: steps.length,
        final: index + approvalCount(ctx, w) >= steps.length,
        approve: !!permit.approve,
        reject: !!permit.reject,
      })
    }
  const known = new Set(files.flatMap((f) => [f.holder, ...f.booking_holders.map((h) => h.holder)]))
  return {
    version: ctx.settings.version,
    day,
    levels: rules.levels,
    categories: rules.categories,
    rights,
    members: [...ctx.owners.values()]
      .filter((m) => rights.membership || known.has(m.id))
      .map(({ id, login, name, status }) => ({ id, login, name, status })),
    plots: rights.registry ? await plots(ctx) : [],
    plans: plans.map((p) => ({ id: p.id, name: p.name, ...p.terms, archived: p.archived })),
    files: files.map((f) => {
      const a = f.booking_allotments,
        { schedule, ...totals } = balanceFor(f.plan, f.schedule, paymentRows(f), day)
      return {
        id: f.id,
        reference: f.reference,
        holder: f.holder,
        booked: iso(f.booked),
        size: f.size,
        category: f.category,
        planId: f.plan_id,
        plan: f.plan,
        total: f.plan.total,
        ...totals,
        status: f.status,
        reason: f.reason,
        review: reviews.get(f.id),
        property: a?.property ?? null,
        method: a?.method ?? null,
        allotted: a ? iso(a.allotted) : null,
        decision: a?.decision ?? null,
      }
    }),
  }
}
async function find(ctx, id) {
  const [f] = await readFiles(ctx, key(id))
  check(f, 'Booking file not found.', 404)
  return f
}
async function log(ctx, id, event, values = {}) {
  await ctx.model.booking_events.create({
    data: { society: ctx.slug, file_id: id, event, snapshot: { ...values, actor: ctx.actor.login } },
  })
}
async function plan(ctx, b) {
  const { model, slug: society } = ctx
  const where = { society, id: b.id ? key(b.id) : undefined }
  if (b.id) check(await model.booking_plans.findFirst({ where }), 'Plan unavailable.', 404)
  if (b.op === 'archive') {
    check(b.id && typeof b.archived === 'boolean')
    await model.booking_plans.update({ where, data: { archived: b.archived } })
    return { id: b.id }
  }
  const name = line(b.name, 'Plan name', 80)
  const existing = await model.booking_plans.findMany({
    where: { society },
    select: { name: true, id: true },
  })
  check(
    !existing.some((p) => p.id !== b.id && keyOf(p.name) === keyOf(name)),
    'This plan name is already in use.',
    409,
  )
  const data = { name, terms: validateTerms(b) }
  const p = b.id
    ? await model.booking_plans.update({ where, data })
    : await model.booking_plans.create({ data: { society, ...data } })
  return { id: p.id }
}
async function book(ctx, b) {
  const { slug: society, model } = ctx
  const old = b.id ? await find(ctx, b.id) : null
  const ref = reference(b.reference)
  if (old)
    check(
      old.status === 'Rejected' && old.reference === ref,
      'Only a rejected application can be resubmitted. Keep the original reference.',
      409,
    )
  else
    check(
      !(await model.booking_files.findUnique({
        where: { society_ref_key: { society, ref_key: keyOf(ref) } },
      })),
      'File reference already registered.',
      409,
    )
  const template = await model.booking_plans.findFirst({
    where: { society, id: key(b.planId), archived: false },
  })
  check(template, 'Choose an active payment plan.')
  const holder = owner(ctx, b.holder)
  const plan = { name: template.name, ...validateTerms(b.plan ?? template.terms) }
  const booked = dateOnly(b.booked)
  check(booked <= ctx.day, 'The booking date cannot be in the future.')
  check(ctx.rules.categories.includes(b.category), 'Choose a configured property category.')
  const schedule = validateSchedule(plan, booked, b.schedule)
  const data = {
    reference: ref,
    ref_key: keyOf(ref),
    holder: holder.id,
    category: b.category,
    size: line(b.size, 'Size', 60),
    booked: new Date(booked),
    plan_id: template.id,
    plan,
    original: schedule,
    schedule,
    status: 'Pending',
    reason: null,
  }
  const { id } = old
    ? await model.booking_files.update({ where: { society, id: old.id }, data })
    : await model.booking_files.create({ data: { society, ...data } })
  const { charges, applications } = ctx.society.rules
  await model.work_items.create({
    data: {
      society,
      module: '08',
      booking_id: id,
      title: 'Booking · ' + ref + ' · ' + holder.name,
      approval: true,
      snapshots: { charges, applications },
    },
  })
  if (ctx.org) await sync(ctx.db, ctx.society)
  await log(ctx, id, old ? 'Application resubmitted' : 'Booking submitted', {
    holder: holder.id,
    plan,
    schedule,
    booked,
    category: data.category,
    size: data.size,
  })
  return { id }
}
async function decide(ctx, f, b) {
  const { slug: society, actor, model } = ctx,
    id = f.id,
    approve = b.op === 'approve'
  check(f.status === 'Pending', 'This file is no longer awaiting a decision.', 409)
  const w = await model.work_items.findFirst({
    where: { society, module: '08', booking_id: id, resolved_at: null },
  })
  check(w, 'No open booking review was found.', 409)
  const reason = !approve && b.reason ? line(b.reason, 'Reason', 300) : null
  const resolution = approve ? 'Booking approved' : 'Booking rejected'
  if (ctx.org && w.routing.steps?.length) {
    const { index, steps } = w.routing
    const done = await advanceReview(
      ctx,
      { index, decision: approve ? 'Approve' : 'Reject', note: 'Booking ' + f.reference },
      w,
    )
    if (!done) {
      await log(ctx, id, 'Review completed', { step: steps[index] })
      await sync(ctx.db, ctx.society)
      return { id, intermediate: true }
    }
  } else
    await model.work_items.update({
      where: { id: w.id, society },
      data: {
        resolution,
        resolved_at: new Date(),
        resolved_by: actor.super ? actor.id : null,
        resolved_staff: actor.super ? null : actor.id,
      },
    })
  if (approve) {
    owner(ctx, f.holder)
    await model.booking_holders.create({
      data: { society, file_id: id, holder: f.holder, since: f.booked, reference: f.reference },
    })
  }
  await model.booking_files.update({
    where: { society, id },
    data: { status: approve ? 'Booked' : 'Rejected', reason },
  })
  await log(ctx, id, resolution, { reason })
  return { id }
}
async function ledger(ctx, b) {
  const f = await find(ctx, b.id)
  const { slug: society, model } = ctx,
    id = f.id
  if (['approve', 'reject'].includes(b.op)) return decide(ctx, f, b)
  check(['Booked', 'Allotted'].includes(f.status), 'Approve this booking first.', 409)
  const payments = paymentRows(f)
  if (b.op === 'schedule') {
    const schedule = validateSchedule(f.plan, iso(f.booked), b.schedule)
    const current = balanceFor(f.plan, f.schedule, payments, ctx.day).schedule
    for (const [i, r] of current.entries()) {
      const next = schedule[i]
      if (r.due === next.due && r.amount === next.amount) continue
      check(
        r.index && r.due > ctx.day && !r.paid && next.due > ctx.day,
        'Only future unpaid installments can change.',
      )
    }
    await model.booking_files.update({ where: { society, id }, data: { schedule } })
    await log(ctx, id, 'Schedule updated', { schedule })
  } else if (b.op === 'transfer') {
    check(f.status === 'Booked', 'This file already has a plot. Use a property transfer.', 409)
    const holder = owner(ctx, b.holder).id,
      since = dateOnly(b.since)
    check(holder !== f.holder, 'Choose a different holder.')
    check(
      since >= iso(f.booking_holders.at(-1).since) &&
        since <= ctx.day &&
        payments.every((p) => p.paidOn <= since),
      'Transfer on or after the latest payment and holder change, through today.',
    )
    const ref = reference(b.reference)
    check(
      !f.booking_holders.some((h) => keyOf(h.reference) === keyOf(ref)),
      'This reference was already used on this file.',
      409,
    )
    await model.booking_holders.create({
      data: { society, file_id: id, holder, since: new Date(since), reference: ref },
    })
    await model.booking_files.update({ where: { society, id }, data: { holder } })
    await log(ctx, id, 'File transferred', { holder, since, reference: ref })
  } else {
    const { index, amount, channel, payer } = b,
      paidOn = dateOnly(b.paidOn),
      ref = reference(b.reference)
    check(
      paidOn >= iso(f.booked) && paidOn <= ctx.day,
      'Choose a date from the booking date through today.',
    )
    const current = f.booking_holders.findLast((h) => iso(h.since) <= paidOn)
    check(current?.holder === key(payer), 'Select the holder on the payment date.')
    check(['Cash', 'Cheque', 'Bank', 'Wallet'].includes(channel), 'Choose a valid payment method.')
    balanceFor(f.plan, f.schedule, [...payments, { index, amount, paidOn }], ctx.day)
    check(
      !(await model.booking_payments.findUnique({
        where: { society_ref_key: { society, ref_key: keyOf(ref) } },
      })),
      'This receipt has already been recorded.',
      409,
    )
    await model.booking_payments.create({
      data: {
        society,
        file_id: id,
        payer,
        installment: index,
        amount,
        reference: ref,
        ref_key: keyOf(ref),
        channel,
        paid_on: new Date(paidOn),
      },
    })
    await log(ctx, id, 'Payment recorded', { reference: ref, index, amount, payer, paidOn })
  }
  return { id }
}
export async function bookings(pool, slug, surface, token, q = {}, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const write = !!b && b.op !== 'preview'
    if (!write) await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
    const ctx = await context(db, slug, surface, token, write)
    ctx.model = db.prisma
    ctx.day = today()
    ctx.rights = rights(ctx)
    ctx.rules = ctx.society.rules.properties
    const approved = await ctx.model.memberships.findMany({
      where: { society: slug, status: 'Approved' },
      select: { id: true },
    })
    const ids = new Set(approved.map((m) => m.id))
    ctx.owners = new Map(
      ctx.people.filter((p) => p.kind === 'owner' && ids.has(p.id)).map((p) => [p.id, p]),
    )
    if (!b) return q.item ? details(ctx, await find(ctx, q.item)) : listing(ctx)
    const routes = {
      plan: ['plan', plan],
      archive: ['plan', plan],
      book: ['create', book],
      approve: ['approve', ledger],
      reject: ['reject', ledger],
      schedule: ['edit', ledger],
      transfer: ['transfer', ledger],
      pay: ['pay', ledger],
      allot: ['allot', allot],
      preview: ['allot', allot],
      import: ['allot', allot],
    }
    check(typeof b.op === 'string' && Object.hasOwn(routes, b.op), 'Unknown booking operation.')
    const [permission, handler] = routes[b.op]
    if (b.op === 'transfer' && ctx.society.modules['10'] !== 'Disabled' && can(ctx.actor, '08:Approve'))
      check(false, 'Start a file transfer in Transfers & inheritance.', 409)
    deny(ctx.rights[permission])
    check(b.version === ctx.settings.version, 'Booking records have changed. Refresh and try again.', 409)
    const result = await handler(ctx, b)
    if (write)
      await ctx.model.access_settings.update({
        where: { society: slug },
        data: { version: { increment: 1 } },
      })
    return result
  })
}

import { transaction, one } from '../data.mjs'
import { today } from '../org/model.mjs'
import { check, line } from '../validation.mjs'
import { context, finishDepartures, deny, key, number, dateOnly } from '../access/core.mjs'
import { active, personnel } from '../access/policy.mjs'
import { readings } from './seed.mjs'
import { authorize, report, principal, mergeLayout } from './report.mjs'
import { types, stages, kinds, accounts } from './options.mjs'
const stale = (ok) => check(ok, 'This dashboard changed. Refresh before saving.', 409)
const optional = (v) => (v ? line(v, 'Value', 60) : '')
async function layout(ctx, allowed, b) {
  const { db, slug } = ctx,
    id = principal(ctx)
  const old = await one(
    db,
    'SELECT * FROM dashboard_layouts WHERE society=$1 AND account=$2' + (b ? ' FOR UPDATE' : ''),
    [slug, id],
  )
  const result = mergeLayout(old, allowed)
  if (b) {
    stale(old && old.version === b.version)
    check(
      Array.isArray(b.order) &&
        Array.isArray(b.hidden) &&
        b.order.length === allowed.length &&
        allowed.every((k) => b.order.includes(k)) &&
        b.hidden.every((k) => allowed.includes(k)),
      'Invalid widget selection.',
    )
    const ordering = [...b.order, ...old.ordering.filter((k) => !allowed.includes(k))]
    const hidden = [...new Set([...b.hidden, ...old.hidden.filter((k) => !allowed.includes(k))])]
    await db.query(
      'UPDATE dashboard_layouts SET ordering=$3,hidden=$4,version=version+1 WHERE society=$1 AND account=$2',
      [slug, id, ordering, hidden],
    )
  } else if (!old) {
    await db.query(
      'INSERT INTO dashboard_layouts(society,account,ordering) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
      [slug, id, result.order],
    )
  } else {
    const added = allowed.filter((k) => !old.ordering.includes(k))
    if (added.length) {
      const saved = await one(
        db,
        'UPDATE dashboard_layouts SET ordering=ordering||$3::text[],version=version+1 WHERE society=$1 AND account=$2 AND version=$4 RETURNING version',
        [slug, id, added, old.version],
      )
      if (saved) result.version = saved.version
    }
  }
  return result
}
function measure(n, max) {
  if (n == null) return null
  check(Number.isFinite(n) && n >= 0 && n <= max, 'Check the progress values.')
  return n
}
async function update(ctx, b) {
  const { db, slug, actor, org } = ctx,
    has = authorize(ctx)
  if (b.op === 'readings') {
    deny(has('28', 'Edit'))
    const prior = (await one(db, 'SELECT * FROM infrastructure_readings WHERE society=$1 FOR UPDATE', [
      slug,
    ])) || { version: 0, categories: readings() }
    stale(prior.version === b.version)
    check(Array.isArray(b.categories) && b.categories.length === 9)
    const data = b.categories.map((row, i) => {
      check(
        row &&
          ['Manual', 'Automatic'].includes(row.mode) &&
          Number.isInteger(row.weight) &&
          row.weight >= 0 &&
          row.weight <= 100,
        'Use whole percentage weights from 0 to 100.',
      )
      deny(row.weight === prior.categories[i].weight || (actor.super && actor.society === slug))
      const manual = measure(row.manual, 100),
        complete = measure(row.complete, 1e12),
        planned = measure(row.planned, 1e12)
      check(
        (complete == null && planned == null) || (planned > 0 && complete != null && complete <= planned),
        'Enter completed and planned quantities together. Completed cannot exceed planned.',
      )
      return { mode: row.mode, weight: row.weight, manual, complete, planned }
    })
    check(data.reduce((s, c) => s + c.weight, 0) === 100, 'Infrastructure weights must total 100%.')
    await db.query(
      `INSERT INTO infrastructure_readings(society,categories,updated_by) VALUES($1,$2,$3)
 ON CONFLICT(society) DO UPDATE SET categories=$2,updated_by=$3,version=infrastructure_readings.version+1,updated_at=now()`,
      [slug, JSON.stringify(data), actor.login],
    )
    return
  }
  stale(ctx.settings.version === b.version)
  if (b.op === 'property') {
    deny(ctx.admin && has('06', 'Edit'))
    const current = await ctx.property(b.id)
    check(types.includes(b.type) && typeof b.confirmed === 'boolean' && typeof b.certificate === 'boolean')
    const portions = number(b.portions, 1, 100000),
      occupied = b.occupied == null ? null : number(b.occupied, 0, portions)
    if (b.certificate !== !!current.facts.certificate) deny(has('12', 'Approve'))
    if (b.confirmed !== !!current.facts.confirmed) deny(has('06', 'Approve'))
    if (!has('09')) b.awaiting = !!current.facts.awaiting
    if (b.awaiting !== !!current.facts.awaiting) {
      deny(has('09', 'Edit'))
      check(
        !(await db.prisma.service_cases.findFirst({
          where: {
            society: slug,
            module: '09',
            property: current.id,
            OR: [{ closed_at: null }, { issued: { not: null } }],
          },
        })),
        'Manage the handover in Possession.',
        409,
      )
    }
    const facts = {
      type: b.type,
      size: optional(b.size),
      ...Object.fromEntries(
        ['phase', 'sector', 'block', 'street']
          .filter((k) => Object.hasOwn(current.facts, k))
          .map((k) => [k, current.facts[k]]),
      ),
      portions,
      occupied,
      confirmed: b.confirmed,
      certificate: b.certificate,
      building: !!b.building && !b.confirmed && !b.certificate,
      awaiting: !!b.awaiting,
    }
    await db.query('UPDATE access_properties SET facts=$2 WHERE id=$1 AND society=$3', [
      current.id,
      facts,
      slug,
    ])
  } else if (b.op === 'recovery' || b.op === 'receipt') {
    const recovery = b.op === 'recovery'
    deny(has('20') && (recovery ? has('23', 'Edit') : has('21', 'Create')))
    const bill = await one(
      db,
      "SELECT * FROM resident_records WHERE society=$1 AND id=$2 AND kind='Bill' AND paid<charge FOR UPDATE",
      [slug, key(b.id)],
    )
    check(bill, 'The bill has already been paid or is unavailable.', 409)
    const day = dateOnly(b.date)
    check(day <= today(), 'Choose a date no later than today.')
    if (recovery) {
      check(stages.includes(b.stage))
      await db.query(
        'INSERT INTO collection_cases(society,bill,effective,stage,actor) VALUES($1,$2,$3,$4,$5)',
        [slug, bill.id, day, b.stage, actor.login],
      )
    } else {
      check(accounts.includes(b.channel))
      await db.query(
        'INSERT INTO access_payments(society,bill,person,amount,reference,paid_on,channel) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [
          slug,
          bill.id,
          bill.payer || bill.person,
          number(b.amount, 1, bill.charge - bill.paid),
          line(b.reference, 'Reference', 80),
          day,
          b.channel,
        ],
      )
    }
  } else if (b.op === 'entry') {
    deny(b.kind === 'Budget' ? has('25', 'Create') : has('24', 'Create'))
    check(kinds.includes(b.kind) && dateOnly(b.date) <= today())
    const account = ['Budget', 'Vendor invoice'].includes(b.kind) ? null : b.account
    if (!['Budget', 'Vendor invoice'].includes(b.kind)) check(accounts.includes(account))
    if (b.department) deny(org && org.teams.some((d) => d.id === b.department && d.state === 'Active'))
    await db.query(
      'INSERT INTO financial_activity(society,effective,kind,description,amount,account,department,actor) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [
        slug,
        b.date,
        b.kind,
        line(b.description, 'Description', 120),
        number(b.amount, 1, 2147483647),
        account,
        b.department || null,
        actor.login,
      ],
    )
  } else if (b.op === 'alert') {
    deny(actor.super && has('38', 'Create'))
    check(
      Array.isArray(b.recipients) &&
        b.recipients.every(
          (id) =>
            id === 'super' ||
            ctx.people.some((p) => p.id === id && personnel.includes(p.kind) && active(p)),
        ),
    )
    const title = line(b.title, 'Title', 80)
    const message = line(b.message, 'Message', 240)
    await db.query(
      "INSERT INTO dashboard_notices(society,title,message,module,critical,recipients,actor) VALUES($1,$2,$3,'38',$4,$5,$6)",
      [slug, title, message, !!b.critical, b.recipients, actor.login],
    )
    const { deliver } = await import('../notify/deliver.mjs')
    await deliver(db, slug, {
      ids: b.recipients,
      title,
      body: message,
      href: '#dashboard',
      source: '38',
    })
  } else if (b.op === 'closeAlert') {
    deny(actor.super)
    const row = await one(
      db,
      'UPDATE dashboard_notices SET closed_at=now() WHERE society=$1 AND id=$2 AND closed_at IS NULL RETURNING module',
      [slug, key(b.id)],
    )
    deny(row && has(row.module))
  } else check(false, 'Unknown action.', 404)
  await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
  await db.query('UPDATE societies SET revision=revision+1 WHERE slug=$1', [slug])
}
export async function dashboard(pool, slug, surface, token, q = {}, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    if (!b) await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
    const ctx = await context(db, slug, surface, token, !!b)
    const has = authorize(ctx)
    if (b && b.op !== 'layout') {
      await update(ctx, b)
      return { ok: true }
    }
    const result = await report(ctx, b ? {} : q)
    if (q.metric && !b) return result
    const saved = await layout(ctx, result.allowed, b)
    if (b) return { ok: true }
    result.layout = saved
    result.actions = {
      certify: has('12', 'Approve'),
      confirm: has('06', 'Approve'),
      possession: has('09', 'Edit'),
      finance: has('24', 'Create'),
      budget: has('25', 'Create'),
    }
    if (result.multi && (result.actions.finance || result.actions.budget))
      result.teams = ctx.org.teams.filter((d) => d.state === 'Active').map(({ id, name }) => ({ id, name }))
    return result
  })
}

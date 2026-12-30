import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows, number, dateOnly } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { check, line } from '../validation.mjs'
import { today } from '../org/model.mjs'
import { generateBills, applyLatePenalties } from './engine.mjs'

function rights(ctx) {
  const { actor, society } = ctx
  const on = (code) => society.modules[code] === 'Enabled' && can(actor, code + ':View')
  const act = (code, a = 'View') => on(code) && can(actor, code + ':' + a)
  deny(on('20') || on('23') || (society.modules['22'] === 'Enabled' && can(actor, '20:View')))
  return {
    billing: on('20'),
    rateEdit: act('20', 'Edit'),
    rateCreate: act('20', 'Create'),
    run: act('20', 'Create'),
    utility: society.modules['22'] === 'Enabled' && act('20', 'Create'),
    recovery: on('23'),
    recoveryEdit: act('23', 'Edit'),
    waiverApprove: act('23', 'Approve'),
    collections: on('21'),
    payVerify: act('21', 'Approve'),
    payReject: act('21', 'Reject'),
    payCreate: act('21', 'Create'),
  }
}

async function workspace(ctx) {
  const { db, slug } = ctx
  const rates = await rows(
    db,
    `SELECT id,name,schedule,utility,amount,due_days,criteria,effective_from::text AS effective_from,effective_to::text AS effective_to,version
     FROM billing_rates WHERE society=$1 AND archived_at IS NULL ORDER BY name`,
    slug,
  )
  const settings =
    (await one(db, 'SELECT * FROM billing_settings WHERE society=$1', [slug])) ||
    (await one(db, 'INSERT INTO billing_settings(society) VALUES($1) RETURNING *', [slug]))
  const runs = await rows(
    db,
    `SELECT id,period::text,utility_only,actor,created_at FROM billing_runs WHERE society=$1 ORDER BY id DESC LIMIT 12`,
    slug,
  )
  const waivers = ctx.rights.recovery
    ? await rows(
        db,
        `SELECT w.*, r.title, p.address FROM recovery_waivers w
       JOIN resident_records r ON r.id=w.bill JOIN access_properties p ON p.id=r.property
       WHERE w.society=$1 ORDER BY w.id DESC LIMIT 50`,
        slug,
      )
    : []
  const bills = ctx.rights.billing
    ? await rows(
        db,
        `SELECT r.id,r.title,r.charge,r.paid,r.principal,r.penalty,r.waived_penalty,p.address,
       (r.due_at AT TIME ZONE 'Asia/Karachi')::date::text AS due
       FROM resident_records r JOIN access_properties p ON p.id=r.property
       WHERE r.society=$1 AND r.kind='Bill' ORDER BY r.issued_on DESC LIMIT 200`,
        slug,
      )
    : []
  return {
    version: ctx.settings.version,
    rights: ctx.rights,
    rates,
    settings,
    runs,
    waivers,
    bills,
    levels: ctx.society.rules.properties.levels,
    classes: ctx.society.rules.properties.classes,
    categories: ctx.society.rules.properties.categories,
    sizes: ctx.society.rules.properties.sizes,
  }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  check(b.version === ctx.settings.version, 'Records changed. Refresh before submitting again.', 409)
  if (b.op === 'rate') {
    if (b.id) deny(ctx.rights.rateEdit)
    else deny(ctx.rights.rateCreate)
    const schedule = b.schedule
    check(['Monthly', 'OneTime'].includes(schedule), 'Choose monthly or one-time.')
    const amount = number(b.amount, 0, 2147483647)
    const due_days = number(b.dueDays ?? 14, 0, 3650)
    const effective_from = dateOnly(b.effectiveFrom)
    const effective_to = b.effectiveTo ? dateOnly(b.effectiveTo) : null
    const criteria = b.criteria && typeof b.criteria === 'object' ? b.criteria : {}
    const utility = !!b.utility && ctx.society.modules['22'] === 'Enabled'
    if (b.id) {
      const row = await one(
        db,
        `UPDATE billing_rates SET name=$3,schedule=$4,utility=$5,amount=$6,due_days=$7,criteria=$8,effective_from=$9,effective_to=$10,version=version+1
       WHERE society=$1 AND id=$2 AND archived_at IS NULL RETURNING id`,
        [
          slug,
          key(b.id),
          line(b.name, 'Rate name'),
          schedule,
          utility,
          amount,
          due_days,
          JSON.stringify(criteria),
          effective_from,
          effective_to,
        ],
      )
      check(row, 'Rate unavailable.', 409)
    } else {
      await db.query(
        `INSERT INTO billing_rates(society,name,schedule,utility,amount,due_days,criteria,effective_from,effective_to)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          slug,
          line(b.name, 'Rate name'),
          schedule,
          utility,
          amount,
          due_days,
          JSON.stringify(criteria),
          effective_from,
          effective_to,
        ],
      )
    }
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'archiveRate') {
    deny(ctx.rights.rateEdit)
    await db.query('UPDATE billing_rates SET archived_at=now() WHERE society=$1 AND id=$2', [slug, key(b.id)])
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'exception') {
    deny(ctx.rights.rateEdit)
    const property = (await ctx.property(b.property)).id
    check(['Waive', 'CustomAmount', 'FixedPayer'].includes(b.kind), 'Invalid exception.')
    await db.query(
      `INSERT INTO billing_exceptions(society,property,rate,kind,value,effective_from,effective_to)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        slug,
        property,
        b.rate ? key(b.rate) : null,
        b.kind,
        JSON.stringify(b.value || {}),
        dateOnly(b.effectiveFrom),
        b.effectiveTo ? dateOnly(b.effectiveTo) : null,
      ],
    )
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'settings') {
    deny(ctx.rights.recoveryEdit)
    const late_amount = number(b.lateAmount ?? 0, 0, 2147483647)
    check(['Fixed', 'None'].includes(b.lateKind), 'Invalid late charge type.')
    const grace_days = number(b.graceDays ?? 0, 0, 365)
    await db.query(
      `UPDATE billing_settings SET reminder_days=$2,late_kind=$3,late_amount=$4,grace_days=$5,version=version+1 WHERE society=$1`,
      [slug, b.reminderDays || [7, 14], b.lateKind, late_amount, grace_days],
    )
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'generate') {
    deny(ctx.rights.run)
    const utilityOnly = !!b.utility && ctx.rights.utility
    const period = b.period ? dateOnly(b.period) : today()
    const result = await generateBills(db, ctx, { period, utilityOnly, rateId: b.rateId ? key(b.rateId) : null })
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return result
  }
  if (b.op === 'latePenalties') {
    deny(ctx.rights.recoveryEdit)
    const result = await applyLatePenalties(db, ctx, b.asOf ? dateOnly(b.asOf) : today())
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return result
  }
  if (b.op === 'waiver') {
    deny(ctx.rights.recoveryEdit)
    const bill = await one(
      db,
      `SELECT * FROM resident_records WHERE id=$1 AND society=$2 AND kind='Bill' FOR UPDATE`,
      [key(b.bill), slug],
    )
    check(bill && bill.penalty > bill.waived_penalty, 'No penalty available to waive.', 409)
    const amount = number(b.amount, 1, bill.penalty - bill.waived_penalty)
    await db.query(
      `INSERT INTO recovery_waivers(society,bill,amount,note,requested_by) VALUES($1,$2,$3,$4,$5)`,
      [slug, bill.id, amount, line(b.note, 'Note', 240), actor.login],
    )
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'decideWaiver') {
    deny(
      (b.decision === 'Approve' && ctx.rights.waiverApprove) ||
        (b.decision === 'Reject' && ctx.rights.payReject),
    )
    const row = await one(
      db,
      `SELECT * FROM recovery_waivers WHERE id=$1 AND society=$2 AND status='Pending' FOR UPDATE`,
      [key(b.id), slug],
    )
    check(row, 'Waiver already decided.', 409)
    if (b.decision === 'Approve') {
      const bill = await one(db, `SELECT * FROM resident_records WHERE id=$1 FOR UPDATE`, [row.bill])
      const nextWaived = bill.waived_penalty + row.amount
      check(nextWaived <= bill.penalty, 'Waiver exceeds penalty.', 409)
      await db.query(
        `UPDATE resident_records SET waived_penalty=$2, charge=principal+penalty-$2 WHERE id=$1`,
        [bill.id, nextWaived],
      )
    }
    await db.query(
      `UPDATE recovery_waivers SET status=$2,decided_by=$3,decided_at=now(),version=version+1 WHERE id=$1 AND society=$4`,
      [row.id, b.decision === 'Approve' ? 'Approved' : 'Rejected', actor.login, slug],
    )
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'installment') {
    deny(ctx.rights.recoveryEdit)
    const bill = await one(
      db,
      `SELECT * FROM resident_records WHERE id=$1 AND society=$2 AND kind='Bill' AND paid<charge`,
      [key(b.bill), slug],
    )
    check(bill, 'Bill not eligible.', 409)
    await db.query(
      `INSERT INTO recovery_installments(society,bill,due_on,amount,note,actor) VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        bill.id,
        dateOnly(b.dueOn),
        number(b.amount, 1, bill.charge - bill.paid),
        line(b.note, 'Note', 240),
        actor.login,
      ],
    )
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'notice') {
    deny(ctx.rights.recoveryEdit)
    const noticeText = line(b.message, 'Message', 500)
    const bill = await one(
      db,
      `SELECT person FROM resident_records WHERE id=$1 AND society=$2 AND kind='Bill'`,
      [key(b.bill), slug],
    )
    await db.query(
      `INSERT INTO recovery_notices(society,bill,kind,message,actor) VALUES($1,$2,$3,$4,$5)`,
      [slug, key(b.bill), line(b.kind, 'Notice type', 60), noticeText, actor.login],
    )
    if (bill?.person) {
      const { deliver } = await import('../notify/deliver.mjs')
      await deliver(db, slug, {
        ids: [bill.person],
        title: 'Outstanding dues',
        body: noticeText,
        href: '#activity',
        source: '23',
      })
    }
    await db.query(
      'INSERT INTO collection_cases(society,bill,effective,stage,actor) VALUES($1,$2,$3,$4,$5)',
      [slug, key(b.bill), today(), 'Recovery', actor.login],
    )
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function billing(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const write = !!b
    const ctx = await context(db, slug, surface, token, write)
    ctx.rights = rights(ctx)
    if (!b) return workspace(ctx)
    const result = await mutate(ctx, b)
    ctx.settings = await one(db, 'SELECT * FROM access_settings WHERE society=$1', [slug])
    return { ...(await workspace(ctx)), ...result }
  })
}
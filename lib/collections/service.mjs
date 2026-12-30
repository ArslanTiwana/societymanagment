import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows, number, dateOnly } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { check, line } from '../validation.mjs'
import { today } from '../org/model.mjs'

export const channels = ['Cash', 'Cheque', 'Bank', 'Wallet']

function rights(ctx) {
  const { actor, society } = ctx
  deny(society.modules['21'] === 'Enabled' && can(actor, '21:View'))
  return {
    create: can(actor, '21:Create'),
    approve: can(actor, '21:Approve'),
    reject: can(actor, '21:Reject'),
  }
}

async function workspace(ctx) {
  const { db, slug } = ctx
  const payments = await rows(
    db,
    `SELECT a.id,a.amount,a.reference,a.status,a.paid_on::text AS paid_on,a.channel,a.submitted_at,
     r.id AS bill,r.title,r.charge,r.paid AS bill_paid,p.address,u.full_name AS payer_name
     FROM access_payments a
     JOIN resident_records r ON r.id=a.bill
     JOIN access_properties p ON p.id=r.property
     JOIN access_people u ON u.id=a.person
     WHERE a.society=$1 ORDER BY a.submitted_at DESC LIMIT 300`,
    slug,
  )
  return { version: ctx.settings.version, rights: rights(ctx), payments, channels }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  const r = rights(ctx)
  check(b.version === ctx.settings.version, 'Records changed. Refresh before submitting again.', 409)
  if (b.op === 'record') {
    deny(r.create)
    check(channels.includes(b.channel), 'Select a payment channel.')
    const bill = await one(
      db,
      `SELECT * FROM resident_records WHERE id=$1 AND society=$2 AND kind='Bill' FOR UPDATE`,
      [key(b.bill), slug],
    )
    check(bill && bill.paid < bill.charge, 'Bill already paid.', 409)
    const day = dateOnly(b.paidOn)
    check(day <= today(), 'Payment date cannot be in the future.')
    const amount = number(b.amount, 1, bill.charge - bill.paid)
    await db.query(
      `INSERT INTO access_payments(society,bill,person,amount,reference,paid_on,channel) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        slug,
        bill.id,
        bill.payer || bill.person,
        amount,
        line(b.reference, 'Reference', 80),
        day,
        b.channel,
      ],
    )
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'verify') {
    deny(
      (b.decision === 'Approve' && r.approve) || (b.decision === 'Reject' && r.reject),
    )
    const payment = await one(
      db,
      `UPDATE access_payments SET reviewed_by=$3,reviewed_at=now(),status=$4
       WHERE society=$1 AND id=$2 AND status='Pending' RETURNING *`,
      [slug, key(b.id), actor.login, b.decision === 'Approve' ? 'Verified' : 'Rejected'],
    )
    check(payment, 'Payment already reviewed.', 409)
    if (b.decision === 'Approve') {
      const changed = await one(
        db,
        `UPDATE resident_records SET paid=paid+$1,
         status=CASE WHEN paid+$1>=charge THEN 'Paid' ELSE status END
         WHERE society=$2 AND id=$3 AND paid+$1<=charge RETURNING id`,
        [payment.amount, slug, payment.bill],
      )
      check(changed, 'Review the remaining balance before accepting this amount.', 409)
    }
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function collections(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const write = !!b
    const ctx = await context(db, slug, surface, token, write)
    if (!b) return workspace(ctx)
    await mutate(ctx, b)
    ctx.settings = await one(db, 'SELECT * FROM access_settings WHERE society=$1', [slug])
    return workspace(ctx)
  })
}
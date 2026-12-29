import { today } from '../org/model.mjs'
import { dateOnly } from './core.mjs'
import { one } from '../data.mjs'
import { check, line } from '../validation.mjs'
import { key, deny, rows, number } from './core.mjs'
import { serviceModules, can, visibleRecord, canPay } from './policy.mjs'

export async function requestQueue(ctx) {
  const { db, slug, actor, society } = ctx
  const available = Object.entries(serviceModules)
    .filter(
      ([kind, code]) =>
        kind !== 'Bill' && society.modules[code] === 'Enabled' && can(actor, code + ':View'),
    )
    .map(([kind]) => kind)
  const requests = await rows(
    db,
    `SELECT r.id,r.kind,r.title,r.status,p.address,u.full_name AS creator,r.due_at FROM resident_records r
 JOIN access_properties p ON p.id=r.property JOIN access_people u ON u.id=r.person
 WHERE r.society=$1 AND r.kind=ANY($2) AND r.status IN ('Open','In progress') ORDER BY p.address,r.title`,
    slug,
    available,
  )
  let payments = []
  if (society.modules['21'] === 'Enabled' && can(actor, '21:View')) {
    payments = await rows(
      db,
      `SELECT a.id,a.amount,a.reference,a.status,a.paid_on::text,a.submitted_at,r.title,p.address,u.full_name AS creator
     FROM access_payments a JOIN resident_records r ON r.id=a.bill
     JOIN access_properties p ON p.id=r.property JOIN access_people u ON u.id=a.person
     WHERE a.society=$1 ORDER BY a.submitted_at DESC`,
      slug,
    )
  }
  return { requests, payments }
}
export async function review(ctx, b) {
  const { db, slug, actor, society } = ctx
  if (b.op === 'pay') {
    deny(
      ctx.surface === 'resident' &&
        society.modules['20'] === 'Enabled' &&
        society.modules['21'] === 'Enabled',
    )
    const bill = await one(
      db,
      `SELECT * FROM resident_records WHERE id=$1 AND society=$2 AND kind='Bill' FOR UPDATE`,
      [key(b.id), slug],
    )
    deny(bill)
    const prop = await ctx.property(bill.property)
    const link = await one(
      db,
      "SELECT * FROM access_links WHERE property=$1 AND person=$2 AND state IN ('active','vacated')",
      [prop.id, actor.id],
    )
    deny((link || prop.holder === actor.id) && visibleRecord(actor, link, bill) && canPay(actor, bill))
    const paidOn = dateOnly(b.paidOn ?? today())
    check(paidOn <= today(), 'Payment date cannot be in the future.')
    const amount = number(b.amount, 1, bill.charge - bill.paid)
    await db.query(
      `INSERT INTO access_payments(society,bill,person,amount,reference,paid_on) VALUES($1,$2,$3,$4,$5,$6)`,
      [slug, bill.id, actor.id, amount, line(b.reference, 'Payment reference', 80), paidOn],
    )
    return
  }
  deny(ctx.surface !== 'resident')
  if (b.op === 'reviewPayment') {
    deny(
      society.modules['21'] === 'Enabled' &&
        can(actor, '21:View') &&
        ['Approve', 'Reject'].includes(b.decision) &&
        can(actor, '21:' + b.decision),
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
        status=CASE WHEN paid+$1=charge THEN 'Paid' ELSE status END
        WHERE society=$2 AND id=$3 AND paid+$1<=charge RETURNING id`,
        [payment.amount, slug, payment.bill],
      )
      check(changed, 'Review the remaining balance before accepting this amount.', 409)
    }
    return
  }
  const item = await one(
    db,
    `SELECT * FROM resident_records WHERE society=$1 AND id=$2 AND status IN ('Open','In progress') FOR UPDATE`,
    [slug, key(b.id)],
  )
  check(item && item.kind !== 'Bill', 'This request has already been handled.', 409)
  check(
    !(await one(
      db,
      'SELECT 1 FROM work_items WHERE society=$1 AND request_id=$2 AND approval AND resolved_at IS NULL',
      [slug, item.id],
    )),
    'Decide the required approvals in the work queue first.',
    409,
  )
  const code = serviceModules[item.kind]
  deny(society.modules[code] === 'Enabled' && can(actor, code + ':View') && can(actor, code + ':Edit'))
  await db.query("UPDATE resident_records SET status='Closed' WHERE id=$1", [item.id])
}

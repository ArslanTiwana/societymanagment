import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { install } from '../lib/install.mjs'
import { signIn, one } from '../lib/data.mjs'
import { billing } from '../lib/billing/service.mjs'
import { collections } from '../lib/collections/service.mjs'
import { accounting } from '../lib/accounting/service.mjs'
import { mutate } from '../lib/societies.mjs'
import { generate } from '../lib/access/core.mjs'
import { today } from '../lib/org/model.mjs'

test('Modules 20–25 · billing, verification, waiver, vouchers and budgets', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  await install(db, credentials.password)
  const root = await signIn(db, credentials)
  const slug = 'foechs'
  const office = async (body) => billing(db, slug, 'office', root, {}, body)
  const act = async (body) => {
    const current = await office()
    return office({ ...body, version: current.version })
  }
  const property = await one(
    db,
    `SELECT id, holder FROM access_properties WHERE society=$1 AND retired_at IS NULL ORDER BY registered_at LIMIT 1`,
    [slug],
  )
  await db.query(
    `UPDATE access_properties SET facts=facts || '{"occupied":1,"category":"Residential"}'::jsonb, registry_class='House' WHERE id=$1`,
    [property.id],
  )
  await act({
    op: 'rate',
    name: 'Monthly maintenance',
    schedule: 'Monthly',
    amount: 5000,
    dueDays: 14,
    effectiveFrom: '2020-01-01',
    criteria: { occupancy: 'occupied' },
  })
  const run1 = await act({ op: 'generate', period: today() })
  assert.ok(run1.created >= 1)
  const run2 = await act({ op: 'generate', period: today() })
  assert.equal(run2.created, 0)
  const bill = await one(
    db,
    `SELECT r.* FROM resident_records r JOIN billing_issued i ON i.bill=r.id
     WHERE r.society=$1 AND r.property=$2 LIMIT 1`,
    [slug, property.id],
  )
  assert.equal(bill.principal, 5000)
  await act({
    op: 'rate',
    name: 'One-time connection',
    schedule: 'OneTime',
    amount: 2000,
    dueDays: 30,
    effectiveFrom: '2020-01-01',
    criteria: { occupancy: 'occupied' },
  })
  await act({ op: 'generate', period: today() })
  const oneTime = await one(
    db,
    `SELECT COUNT(*)::int AS n FROM billing_issued i JOIN billing_rates r ON r.id=i.rate WHERE i.society=$1 AND r.schedule='OneTime'`,
    [slug],
  )
  assert.ok(oneTime.n >= 1)
  await act({ op: 'settings', lateKind: 'Fixed', lateAmount: 500, graceDays: 0 })
  await db.query(`UPDATE resident_records SET due_at=now()-interval '20 days' WHERE id=$1`, [bill.id])
  await act({ op: 'latePenalties' })
  const penalized = await one(db, 'SELECT penalty, charge FROM resident_records WHERE id=$1', [bill.id])
  assert.equal(penalized.penalty, 500)
  await act({ op: 'waiver', bill: bill.id, amount: 500, note: 'Penalty waiver' })
  const w = await office()
  const waiver = w.waivers.find((x) => x.bill === bill.id)
  await act({ op: 'decideWaiver', id: waiver.id, decision: 'Approve' })
  const afterWaiver = await one(db, 'SELECT charge FROM resident_records WHERE id=$1', [bill.id])
  assert.equal(afterWaiver.charge, 5000)
  const payRef = 'BILL-VERIFY-' + Date.now()
  let col = await collections(db, slug, 'office', root)
  await collections(db, slug, 'office', root, {}, {
    op: 'record',
    version: col.version,
    bill: bill.id,
    amount: 1000,
    reference: payRef,
    paidOn: '2025-11-30',
    channel: 'Wallet',
  })
  col = await collections(db, slug, 'office', root)
  const pending = col.payments.find((p) => p.reference === payRef)
  assert.equal(pending.status, 'Pending')
  await collections(db, slug, 'office', root, {}, {
    op: 'verify',
    version: col.version,
    id: pending.id,
    decision: 'Approve',
  })
  const paid = await one(db, 'SELECT paid FROM resident_records WHERE id=$1', [bill.id])
  assert.equal(paid.paid, 1000)
  const eastPass = generate()
  await mutate(db, root, 'societies', {
    slug: 'eastbill',
    profile: { name: 'East', city: 'Lahore', address: 'Office' },
    username: 'EastAdmin',
    password: eastPass,
  })
  const east = await signIn(db, { society: 'eastbill', username: 'EastAdmin', password: eastPass })
  await assert.rejects(() => billing(db, slug, 'office', east, {}), (e) => e.status === 403)
  col = await collections(db, slug, 'office', root)
  let acct = await accounting(db, slug, 'office', root)
  await accounting(db, slug, 'office', root, {}, {
    op: 'fiscalYear',
    version: acct.version,
    label: 'FY 2025',
    startsOn: '2025-01-01',
    endsOn: '2025-12-31',
  })
  acct = await accounting(db, slug, 'office', root)
  await assert.rejects(
    () =>
      accounting(db, slug, 'office', root, {}, {
        op: 'voucher',
        version: acct.version,
        number: 'JV-UNBAL',
        date: '2025-06-15',
        narration: 'Unbalanced',
        lines: [
          { account: acct.accounts[0].id, debit: 100, credit: 0 },
          { account: acct.accounts[4].id, debit: 0, credit: 90 },
        ],
      }),
    (e) => e.status === 409,
  )
  await accounting(db, slug, 'office', root, {}, {
    op: 'voucher',
    version: acct.version,
    number: 'JV-OK',
    date: '2025-06-15',
    narration: 'Balanced entry',
    lines: [
      { account: acct.accounts[0].id, debit: 500, credit: 0 },
      { account: acct.accounts[4].id, debit: 0, credit: 500 },
    ],
  })
  acct = await accounting(db, slug, 'office', root)
  await accounting(db, slug, 'office', root, {}, {
    op: 'budget',
    version: acct.version,
    fiscalYear: acct.years[0].id,
    name: 'Operations',
    effectiveOn: '2025-01-01',
    amount: 100000,
  })
  acct = await accounting(db, slug, 'office', root)
  const budget = acct.budgets.find((b) => b.name === 'Operations')
  assert.equal(budget.amount, 100000)
  assert.equal(budget.amount - budget.spent, 100000)
})
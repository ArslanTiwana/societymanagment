import test from 'node:test'
import assert from 'node:assert/strict'
import { Invalid } from '../lib/validation.mjs'
import {
  ballotColumns,
  balanceFor,
  scheduleFor,
  validateSchedule,
  validateTerms,
} from '../lib/bookings/terms.mjs'

const plan = Object.freeze({ total: 1001, down: 200, count: 4, interval: 1, late: 25, grace: 2 })
const start = '2028-01-31'
const schedule = Object.freeze(scheduleFor(plan, start).map(Object.freeze))
const receipt = (index, paidOn, amount) => ({ index, paidOn, amount })
const statement = (day, ...payments) => balanceFor(plan, schedule, payments, day)
const invalid = (fn) => assert.throws(fn, (e) => e instanceof Invalid && e.status === 422)

test('Plan boundaries, invalid previews and society-specific ballot headings', () => {
  assert.deepEqual(ballotColumns(['Street', 'Property']), [
    'File reference',
    'Plot reference',
    'Address / Street',
    'Address / Property',
  ])
  assert.deepEqual(validateTerms({ ...plan, name: 'Office plan', id: 'id', archived: true }), plan)
  const values = {
    total: [0, 2147483648, 203],
    down: [-1, 998],
    count: [0, 241],
    interval: [0, 13],
    late: [-1, 2147483648],
    grace: [-1, 366],
  }
  for (const [key, limits] of Object.entries(values))
    for (const value of [...limits, '1', false, undefined, null, NaN, Infinity, 1.2]) {
      const candidate = { ...plan, [key]: value }
      invalid(() => validateTerms(candidate))
      assert.deepEqual(scheduleFor(candidate, start), [])
    }
  for (const date of [
    '2027-02-29',
    '2028-13-01',
    '2028-1-01',
    '2028-01-00',
    '2028-01-32',
    '0000-01-01',
    '2028-01-01T00:00:00Z',
    null,
  ]) {
    assert.deepEqual(scheduleFor(plan, date), [])
    invalid(() => validateSchedule(plan, date, schedule))
    invalid(() => statement(date))
  }
  assert.deepEqual(scheduleFor(plan, '9999-12-31'), [])
  assert.deepEqual(scheduleFor(null, start), [])
})

test('Whole rupees distribute exactly, original-day anchor survives monthly, quarterly and leap year changes', () => {
  assert.deepEqual(schedule, [
    { index: 0, due: start, amount: 200 },
    { index: 1, due: '2028-02-29', amount: 201 },
    { index: 2, due: '2028-03-31', amount: 200 },
    { index: 3, due: '2028-04-30', amount: 200 },
    { index: 4, due: '2028-05-31', amount: 200 },
  ])
  const single = { total: 1, down: 0, count: 1, interval: 1, grace: 0, late: 0 }
  assert.deepEqual(scheduleFor(single, '2026-01-31'), [{ index: 1, due: '2026-02-28', amount: 1 }])
  assert.deepEqual(
    scheduleFor({ ...plan, interval: 3 }, '2026-10-31').map((x) => x.due),
    ['2026-10-31', '2027-01-31', '2027-04-30', '2027-07-31', '2027-10-31'],
  )
  assert.deepEqual(
    scheduleFor({ ...plan, interval: 12 }, '2028-02-29').map((x) => x.due),
    ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29'],
  )
  for (const count of [1, 2, 7, 117, 240])
    for (const down of [0, 10, 2147483647 - count]) {
      const max = { total: 2147483647, down, count, interval: 12, grace: 365, late: 2147483647 }
      const ledger = validateSchedule(max, start, scheduleFor(max, start))
      assert.equal(
        ledger.reduce((s, x) => s + x.amount, 0),
        max.total,
      )
      assert.equal(ledger.length, count + Number(down > 0))
      const future = balanceFor(max, ledger, [], '2300-01-01')
      assert.equal(future.balance, max.total + max.late * ledger.length)
      assert.equal(future.overdue, future.balance)
    }
})

test('Customized terms stay isolated and enforce installment dates, indexes, count, principal and fixed down payment', () => {
  const custom = schedule.map((row) => ({ ...row }))
  custom[1].due = '2028-03-05'
  custom[1].amount -= 30
  custom[2].amount += 30
  const saved = validateSchedule(
    plan,
    start,
    custom.map((row) => ({ ...row, paid: 200, late: 0, otherFee: 1 })),
  )
  assert.deepEqual(saved, custom)
  assert.deepEqual(scheduleFor(plan, start), schedule)
  saved[1].amount = 9
  assert.equal(custom[1].amount, 171)
  for (const patch of [
    { due: start },
    { due: '2028-03-31' },
    { due: '2028-02-30' },
    { index: 0 },
    { index: '1' },
    { amount: 0 },
    { amount: 15.5 },
    { amount: 99 },
  ]) {
    invalid(() => validateSchedule(plan, start, custom.with(1, { ...custom[1], ...patch })))
  }
  invalid(() => validateSchedule(plan, start, custom.with(0, { ...custom[0], due: '2028-01-30' })))
  invalid(() =>
    validateSchedule(
      plan,
      start,
      custom.with(0, { ...custom[0], amount: 201 }).with(1, { ...custom[1], amount: 170 }),
    ),
  )
  invalid(() => validateSchedule(plan, start, custom.slice(1)))
  invalid(() => validateSchedule(plan, start, custom.with(1, null)))
  invalid(() => validateSchedule(plan, start, undefined))
  invalid(() =>
    validateSchedule({ ...plan, down: 0, count: 1 }, start, [{ index: 1, due: start, amount: 1001 }]),
  )
})

test('Down payment, prepayments, inclusive grace and as-of-day ledger', () => {
  const initial = statement(start)
  assert.equal(initial.due, 200)
  assert.equal(initial.overdue, 0)
  assert.equal(initial.balance, 1001)
  assert.equal(initial.nextDue, start)
  const partial = receipt(0, start, 130)
  const early = receipt(2, '2028-02-01', 200)
  const cutoff = receipt(0, '2028-02-02', 70)
  const later = receipt(1, '2028-03-03', 226)
  const history = [later, cutoff, early, partial]
  assert.equal(statement(start, ...history).paid, 130)
  const before = statement('2028-02-01', ...history)
  assert.equal(before.late, 0)
  assert.equal(before.overdue, 70)
  assert.equal(before.balance, 671)
  const onTime = statement('2028-02-29', ...history)
  assert.equal(onTime.late, 0)
  assert.equal(onTime.overdue, 0)
  assert.equal(onTime.due, 201)
  assert.equal(onTime.nextDue, '2028-02-29')
  assert.equal(statement('2028-03-02', ...history).late, 0)
  const laterStatement = statement('2028-03-03', ...history)
  assert.equal(laterStatement.nextDue, '2028-04-30')
  assert.deepEqual(laterStatement.schedule[1], {
    index: 1,
    due: '2028-02-29',
    amount: 201,
    paid: 226,
    late: 25,
    balance: 0,
  })
  assert.equal(laterStatement.balance, 400)
  assert.equal(laterStatement.due, 0)
  const paidOff = statement(
    '2029-01-01',
    ...history,
    receipt(3, '2028-04-30', 200),
    receipt(4, '2028-06-01', 200),
  )
  assert.equal(paidOff.balance, 0)
  assert.equal(paidOff.nextDue, null)
  assert.equal(paidOff.late, 25)
  assert.equal(paidOff.paid, 1026)
  assert.deepEqual(scheduleFor(plan, start), schedule)
})

test('Only one fee accrues on each unpaid installment and backdating cannot cover an overpayment', () => {
  const partial = receipt(0, start, 130)
  assert.equal(statement('2028-02-02', partial).late, 0)
  const overdue = statement('2028-02-03', partial)
  assert.equal(overdue.late, 25)
  assert.equal(overdue.due, 95)
  assert.equal(overdue.overdue, 95)
  assert.equal(statement('2035-12-31', partial).late, 125)
  assert.equal(statement('2028-02-03', partial, receipt(0, '2028-02-03', 70)).overdue, 25)
  const day = '2028-02-10'
  invalid(() => statement(day, partial, receipt(0, '2028-02-02', 95)))
  invalid(() => statement(day, partial, receipt(0, '2028-02-03', 96)))
  invalid(() => statement(day, receipt(0, '2028-02-03', 25), receipt(0, start, 200)))
  invalid(() => statement(day, receipt(1, '2028-02-05', 202)))
  invalid(() => statement(day, receipt(5, start, 1)))
  invalid(() => statement(day, receipt(1, '2028-02-33', 1)))
  for (const bad of [0, -1, 0.25, '1', null, Infinity, 2147483648])
    invalid(() => statement(day, receipt(0, start, bad)))
  const noGrace = balanceFor({ ...plan, grace: 0 }, schedule, [partial], '2028-02-01')
  assert.equal(noGrace.overdue, 95)
  const noLate = balanceFor({ ...plan, late: 0 }, schedule, [partial], day)
  assert.equal(noLate.overdue, 70)
})

import { check, Invalid } from '../validation.mjs'

const maxRupees = 2147483647
const dayMs = 86400000

export function ballotColumns(levels) {
  return ['File reference', 'Plot reference', ...levels.map((level) => 'Address / ' + level)]
}

function whole(value, min, max, label) {
  check(
    Number.isSafeInteger(value) && value >= min && value <= max,
    label + ' must be a whole number between ' + min + ' and ' + max + '.',
  )
}

function validDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000')) return false
  const value = new Date(day)
  return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === day
}

export function validateTerms(raw) {
  check(raw && typeof raw === 'object', 'Choose a payment plan.')
  const { total, down, count, interval, late, grace } = raw
  whole(total, 1, maxRupees, 'Booking price')
  whole(count, 1, 240, 'Installment count')
  whole(interval, 1, 12, 'Months between installments')
  whole(grace, 0, 365, 'Grace period in days')
  whole(late, 0, maxRupees, 'Late charge')
  whole(down, 0, maxRupees, 'Down payment')
  check(total - down >= count, 'Leave at least one rupee for each installment after the down payment.')
  return { total, down, count, interval, late, grace }
}

// Keep the original day as the anchor, so 31 January -> 28 February -> 31 March.
function monthsAfter(start, offset) {
  const date = new Date(start)
  date.setUTCMonth(date.getUTCMonth() + offset + 1, 0)
  check(date.getUTCFullYear() <= 9999, 'The payment schedule extends beyond year 9999.')
  date.setUTCDate(Math.min(start.getUTCDate(), date.getUTCDate()))
  return date.toISOString().slice(0, 10)
}

export function scheduleFor(plan, booked) {
  if (!validDay(booked)) return []
  try {
    const { total, down, count, interval } = validateTerms(plan)
    const amount = Math.floor((total - down) / count)
    const remainder = (total - down) % count
    const rows = down ? [{ index: 0, due: booked, amount: down }] : []
    const start = new Date(booked)
    for (let index = 1; index <= count; index++) {
      rows.push({
        index,
        due: monthsAfter(start, index * interval),
        amount: amount + (index <= remainder ? 1 : 0),
      })
    }
    return rows
  } catch (error) {
    // The editor previews schedules while the user is still typing.
    if (error instanceof Invalid) return []
    throw error
  }
}

function normalizeRows(terms, rows, booked) {
  const { total, down, count } = terms
  check(
    Array.isArray(rows) && rows.length === count + Number(down > 0),
    'The schedule must cover every installment.',
  )
  let sum = 0,
    previous = booked
  const result = []
  for (const [i, entry] of rows.entries()) {
    const index = i + (down ? 0 : 1)
    check(entry?.index === index, 'Keep the installments in order.')
    const { due, amount } = entry
    check(validDay(due), 'Enter a valid due date for each installment.')
    whole(amount, 1, maxRupees, 'Installment amount')
    if (index === 0)
      check(
        amount === down && (!booked || due === booked),
        'The down payment must match the agreed amount and booking date.',
      )
    else
      check(
        !previous || due > previous,
        'Installment dates must increase and start after the booking date.',
      )
    previous = due
    sum += amount
    result.push({ index, due, amount })
  }
  check(sum === total, 'The down payment and installments must add up to the booking price.')
  return result
}

export function validateSchedule(plan, booked, schedule) {
  check(validDay(booked), 'Enter a valid booking date.')
  return normalizeRows(validateTerms(plan), schedule, booked)
}

export function balanceFor(plan, schedule, payments, day) {
  check(validDay(day), 'Enter a valid statement date.')
  check(Array.isArray(payments), 'Check the payment history.')
  const terms = validateTerms(plan)
  const rows = normalizeRows(terms, schedule)
  const asOf = Date.parse(day)
  const ledger = new Map(
    rows.map((row) => [
      row.index,
      { cutoff: Date.parse(row.due) + terms.grace * dayMs, onTime: 0, paid: 0 },
    ]),
  )
  // Payments may be entered out of order. For positive payments the two ceilings
  // are principal through the grace cutoff and principal plus any fee afterward.
  for (const payment of payments) {
    const bucket = ledger.get(payment?.index)
    check(bucket, 'Choose an installment in this schedule.')
    const { paidOn, amount } = payment
    check(validDay(paidOn), 'Enter a valid payment date.')
    whole(amount, 1, maxRupees, 'Payment')
    if (paidOn > day) continue
    bucket.paid += amount
    if (Date.parse(paidOn) <= bucket.cutoff) bucket.onTime += amount
  }
  const totals = { schedule: rows, paid: 0, late: 0, balance: 0, due: 0, nextDue: null, overdue: 0 }
  for (const row of rows) {
    const { cutoff, onTime, paid } = ledger.get(row.index)
    const late = asOf > cutoff && onTime < row.amount ? terms.late : 0
    const balance = row.amount + late - paid
    check(
      onTime <= row.amount && balance >= 0,
      'Payments exceed the amount owed for this installment. Check the payment date and amount.',
    )
    Object.assign(row, { late, paid, balance })
    totals.late += late
    totals.paid += paid
    totals.balance += balance
    if (balance && !totals.nextDue) totals.nextDue = row.due
    if (row.due <= day) totals.due += balance
    if (row.due < day) totals.overdue += balance
  }
  return totals
}

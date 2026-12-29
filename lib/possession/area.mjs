import { check } from '../validation.mjs'

// Use hundredths of one configured unit and whole rupees. Never assume the local
// marla conversion or infer area from a free-text marketing size.
export const units = ['sq ft', 'sq yd', 'sq m', 'marla', 'kanal']
export const maxRupees = 2147483647
function hundredths(value) {
  check(
    ['number', 'string'].includes(typeof value) && /^\d{1,9}(\.\d{1,2})?$/.test(String(value)),
    'Enter each area with at most two decimal places.',
  )
  const [whole, part = ''] = String(value).split('.')
  const area = Number(whole) * 100 + Number(part.padEnd(2, '0'))
  check(area > 0, 'Enter positive areas for both measurements.')
  return area
}

export function compareArea({ allotted, measured }, { unit, chargeRate, refundRate }) {
  const original = hundredths(allotted),
    actual = hundredths(measured),
    difference = actual - original
  check(units.includes(unit), 'Select one unit for both measurements.')
  const rate = difference > 0 ? chargeRate : difference < 0 ? refundRate : 0
  check(Number.isInteger(rate) && rate >= 0 && rate <= maxRupees, 'Set a valid adjustment rate first.')
  const amount = Number((BigInt(Math.abs(difference)) * BigInt(rate) + 50n) / 100n)
  check(amount <= maxRupees, 'This adjustment exceeds the supported bill amount. Check the unit and rates.')
  return {
    unit,
    allotted: original / 100,
    measured: actual / 100,
    difference: difference / 100,
    rate,
    amount,
    kind: amount === 0 ? 'None' : difference > 0 ? 'Charge' : 'Refund',
  }
}

export const propertyChecks = ['All outstanding bills', 'Overdue bills only', 'No property check']
export const fileChecks = ['Due installments', 'Full file balance', 'No file check']
export function blockers(rules, dues) {
  const property =
    rules.bills === propertyChecks[0] ? dues.balance : rules.bills === propertyChecks[1] ? dues.arrears : 0
  const file =
    rules.file === fileChecks[0] ? dues.fileDue : rules.file === fileChecks[1] ? dues.fileBalance : 0
  return { property, file }
}

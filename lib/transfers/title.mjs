import { check } from '../validation.mjs'

export const kinds = ['Sale', 'Gift', 'Partial', 'File', 'Inheritance']
export const pct = (n) => (n / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 }) + '%'
export const total = (map) => Object.values(map).reduce((v, n) => v + n, 0)
export const memberName = (p) => p.name + ' · ' + p.login
export function sameTitle(a, b) {
  return (
    a.holder === b.holder &&
    Object.keys(a.shares).length === Object.keys(b.shares).length &&
    Object.entries(a.shares).every(([id, n]) => b.shares[id] === n)
  )
}

// Members enter percentages of the entire title. Basis points preserve exact shares.
// An heir may already be a co-owner. Their awarded interest adds to the original holding.
export function allocate(title, kind, from, recipients) {
  check(kinds.includes(kind), 'Select a transfer type.')
  const result = { ...title.shares }
  const sourceInterest = kind === 'Sale' ? 10000 : result[from]
  check(Number.isInteger(sourceInterest) && sourceInterest > 0, 'Choose an existing interest to transfer.')
  check(
    Array.isArray(recipients) && recipients.length > 0 && recipients.length <= 10000,
    'Choose at least one recipient.',
  )
  const awarded = {}
  for (const row of recipients) {
    check(
      typeof row?.id === 'string' &&
        row.id &&
        !Object.hasOwn(awarded, row.id) &&
        !Object.hasOwn(Object.prototype, row.id),
      'Choose distinct recipients.',
    )
    check(
      kind === 'Sale' ? !Object.hasOwn(result, row.id) : row.id !== from,
      'Choose a different recipient.',
    )
    check(
      Number.isInteger(row.share) && row.share > 0 && row.share <= 10000,
      'Enter percentages between 0.01 and 100.',
    )
    awarded[row.id] = row.share
  }
  const amount = total(awarded)
  if (kind === 'Partial' || kind === 'Gift') {
    check(amount <= sourceInterest, 'The transfer exceeds the selected owner’s share.')
    if (kind === 'Partial') check(amount < 10000, 'Choose Sale to transfer the full title.')
  } else check(amount === sourceInterest, 'Distribute exactly ' + pct(sourceInterest) + ' of the title.')
  if (kind === 'File') check(recipients.length === 1, 'Choose one incoming file holder.')
  if (kind === 'Sale') return awarded
  result[from] -= amount
  if (!result[from]) delete result[from]
  for (const [id, share] of Object.entries(awarded)) result[id] = (result[id] || 0) + share
  check(total(result) === 10000, 'The ownership shares must add up to 100%.')
  return result
}

export function rulesFor(config, kind) {
  return (
    config.rules?.[kind] || {
      fee: 0,
      documents:
        kind === 'Inheritance'
          ? ['Death certificate', 'Succession documents', 'Heir identification']
          : [
              'Identity documents',
              kind === 'Gift' ? 'Gift deed' : kind === 'File' ? 'Original booking file' : 'Title documents',
            ],
    }
  )
}

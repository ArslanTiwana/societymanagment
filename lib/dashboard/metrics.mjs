import { categories, monthStart, previous, shift, money, breakdowns } from './options.mjs'

export const rate = (part, total) => (total ? Math.round((1000 * part) / total) / 10 : null)
export const sum = (rows, key = 'amount') => rows.reduce((s, x) => s + x[key], 0)
export function groups(list, fn) {
  const out = new Map()
  for (const row of list) {
    const key = fn(row) || 'Unspecified'
    if (!out.has(key)) out.set(key, [])
    out.get(key).push(row)
  }
  return out
}
export function progress(values) {
  let weight = 0,
    value = 0
  const rows = values.map((r, i) => {
    const pct =
      r.mode === 'Manual'
        ? r.manual
        : r.planned && r.complete != null
          ? (r.complete * 100) / r.planned
          : null
    if (pct != null) {
      weight += r.weight
      value += pct * r.weight
    }
    return {
      id: i,
      title: categories[i],
      sub: r.mode + ' · ' + r.weight + '% weight',
      value: pct == null ? 'No reading' : Math.round(pct * 10) / 10 + '%',
    }
  })
  return {
    rows,
    value: weight ? Math.round((10 * value) / weight) / 10 : null,
    incomplete: weight < 99.99999,
  }
}
export function classify(p) {
  const f = p.facts
  const residential = f.type === 'Residential',
    buildable = !['Road', 'Park', 'Public space'].includes(f.type)
  const complete = buildable && !!(f.confirmed || f.certificate)
  const occupied = f.occupied > 0,
    partial = occupied && f.occupied < f.portions
  const block = f.block || p.address.match(/\bBlock\s+([\w-]+)/i)?.[1] || ''
  const status = complete
    ? occupied
      ? partial
        ? 'Partly occupied'
        : 'Occupied'
      : f.occupied === 0
        ? 'Unoccupied'
        : 'Occupancy unknown'
    : f.building
      ? 'Under construction'
      : buildable && f.type
        ? 'Vacant plot'
        : f.type || 'Unclassified'
  return { ...p, residential, buildable, complete, occupied, partial, block, status }
}
export function collections(bills, receipts, from, to) {
  const applied = receipts.filter((p) => p.status === 'Verified' && p.date <= to)
  const paid = new Map()
  for (const p of applied) paid.set(p.bill, (paid.get(p.bill) || 0) + p.amount)
  const unpaid = bills
    .filter((b) => b.issued <= to)
    .map((b) => ({
      ...b,
      balance: b.charge - Math.max(0, b.opening || 0) - (paid.get(b.id) || 0),
      age: b.due ? Math.max(0, (Date.parse(to) - Date.parse(b.due)) / 86400000) : 0,
    }))
    .filter((b) => b.balance > 0)
  const issued = bills.filter((b) => b.issued >= from && b.issued <= to)
  const billed = sum(issued, 'charge'),
    ids = new Set(issued.map((b) => b.id))
  const verified = applied.filter((p) => p.date >= from)
  const current = verified.filter((p) => ids.has(p.bill))
  const pending = receipts.filter((p) => p.status === 'Pending' && p.date >= from && p.date <= to)
  const total = sum(verified)
  return {
    issued,
    billed,
    verified,
    total,
    current,
    pending,
    unpaid,
    overdue: unpaid.filter((b) => b.age > 0),
    recovery: rate(sum(current), billed),
    relative: rate(total, billed),
  }
}
export function compare(receipts, end) {
  const base = monthStart(end),
    last = previous(base),
    prev = monthStart(last)
  const days = Math.min(Number(end.slice(-2)), Number(last.slice(-2)))
  function series(start) {
    const entries = receipts.filter(
      (r) => r.status === 'Verified' && r.date >= start && r.date <= shift(start, days - 1),
    )
    const points = [0]
    for (let i = 0; i < days; i++)
      points.push(points[i] + sum(entries.filter((p) => p.date === shift(start, i))))
    return { start, entries, points, total: points.at(-1) }
  }
  return [series(base), series(prev)]
}
export function balances(entries, receipts, from, to) {
  const settled = receipts
    .filter((p) => p.status === 'Verified' && p.date <= to)
    .map((p) => ({ ...p, kind: 'Income', account: p.channel, description: p.reference, effective: p.date }))
  const all = [...entries.filter((x) => x.effective <= to), ...settled].map((e) => ({
    ...e,
    signed: ['Expense', 'Vendor payment'].includes(e.kind) ? -e.amount : e.amount,
  }))
  const period = all.filter((e) => e.effective >= from)
  const income = period.filter((e) => e.kind === 'Income'),
    expenses = period.filter((e) => e.kind === 'Expense' || e.kind === 'Vendor payment'),
    budget = period.filter((e) => e.kind === 'Budget')
  return {
    income,
    expenses,
    budget,
    cash: all.filter((e) => e.account === 'Cash'),
    bank: all.filter((e) => e.account === 'Bank'),
    vendors: all.filter((e) => ['Vendor invoice', 'Vendor payment'].includes(e.kind)),
    surplus: sum(income) - sum(expenses),
  }
}
export function splitDues(list, mode, level) {
  const byProperty = groups(list, (x) => x.property)
  const amounts = new Map([...byProperty].map(([id, rows]) => [id, sum(rows, 'balance')]))
  const split = groups(list, (x) => {
    const f = x.facts,
      n = amounts.get(x.property)
    switch (mode) {
      case 'Location':
        if (x.levels)
          return (
            x.location[level] &&
            x.levels
              .slice(0, x.levels.indexOf(level) + 1)
              .filter((k) => x.location[k])
              .map((k) => (k === 'Property' ? x.location[k] : k + ' ' + x.location[k]))
              .join(' · ')
          )
        return level === 'Block'
          ? x.block && 'Block ' + x.block
          : level === 'Street'
            ? x.address.match(/Street\s+[\w-]+/i)?.[0] &&
              [x.block && 'Block ' + x.block, x.address.match(/Street\s+[\w-]+/i)[0]]
                .filter(Boolean)
                .join(' · ')
            : f[level.toLowerCase()]
      case 'Owner':
        return x.holderName
      case 'Category & size':
        return [f.type, f.size].filter(Boolean).join(' · ')
      case 'Charge category':
        return x.category
      case 'Days overdue':
        return !x.age
          ? 'Not overdue'
          : x.age <= 30
            ? '1–30 days'
            : x.age <= 60
              ? '31–60 days'
              : x.age <= 90
                ? '61–90 days'
                : 'Over 90 days'
      case 'Amount range':
        return n < 10000 ? 'Below Rs 10,000' : n < 50000 ? 'Rs 10,000–49,999' : 'Rs 50,000 and above'
      case 'Recovery status':
        return x.stage || 'Standard'
      case 'Occupancy':
        return f.occupied == null ? 'Not recorded' : f.occupied ? 'Occupied' : 'Unoccupied'
      default:
        return x.address
    }
  })
  return [...split]
    .map(([title, items]) => ({ title, items, value: sum(items, 'balance') }))
    .sort((a, b) => (mode === breakdowns[9] ? b.value - a.value : a.title.localeCompare(b.title)))
}

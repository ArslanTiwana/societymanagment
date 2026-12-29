export const categories = [
  'Roads and streets',
  'Sewerage system',
  'Stormwater drainage',
  'Electricity distribution',
  'Gas supply',
  'Streetlights',
  'Parks and greenbelts',
  'Boundary walls and entrance gates',
  'Public buildings and facilities',
]
export const types = ['Residential', 'Commercial', 'Road', 'Park', 'Public space', 'Other']
export const stages = ['Standard', 'Installment', 'Recovery', 'Closed']
export const accounts = ['Cash', 'Bank']
export const kinds = ['Income', 'Expense', 'Opening balance', 'Vendor invoice', 'Vendor payment', 'Budget']
export const widgets = {
  totals: 'Society totals',
  mine: 'My work',
  collections: 'Verified collections',
  approvals: 'Pending applications & approvals',
  overdue: 'Overdue complaints',
  properties: 'Property register',
  development: 'Development progress',
  billing: 'Billing & recovery',
  accounts: 'Accounts & membership',
  finance: 'Financial position',
  activity: 'Income & expenses',
  complaints: 'Complaints & maintenance',
  orders: 'Work orders',
  workload: 'Workload',
  alerts: 'Alerts',
}
export const breakdowns = [
  'Location',
  'Property',
  'Owner',
  'Category & size',
  'Charge category',
  'Days overdue',
  'Amount range',
  'Recovery status',
  'Occupancy',
  'Highest balances',
]
export const money = (n) => 'Rs ' + n.toLocaleString('en-PK')
export const fmt = (n, f) =>
  n == null
    ? '—'
    : f === 'money'
      ? money(n)
      : f === 'percent'
        ? n + '%'
        : f === 'hours'
          ? n + ' h'
          : n.toLocaleString('en-PK')
export const monthName = (day) =>
  new Date(day + 'T00:00:00Z').toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
export const iso = (d) => new Date(d).toISOString().slice(0, 10)
export const shift = (date, n) => iso(Date.parse(date) + n * 86400000)
export const monthStart = (day) => day.slice(0, 7) + '-01'
export const previous = (day) => shift(monthStart(day), -1)
export const dayLabel = (day) =>
  new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
export const queues = [
  ['Membership & ownership', ['07']],
  ['Transfers & inheritance', ['10']],
  ['Allotment & possession', ['08', '09']],
  ['NDC, NOC & certificates', ['11']],
  ['Building & construction', ['12']],
  ['Utility connections', ['22']],
  ['Financial approvals', ['20', '21', '23', '24', '25']],
  ['Leave & HR', ['32']],
  ['Purchases', ['33']],
  ['Other applications', []],
]

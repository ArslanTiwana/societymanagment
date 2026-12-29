export const templates = {
  'General Administration': ['Reception', 'Correspondence'],
  'Membership & Transfers': ['Membership', 'Transfers', 'Verification'],
  'Accounts & Finance': ['Collections', 'Payments', 'Accounting'],
  'Engineering & Development': ['Civil Works', 'Electrical Works', 'Roads'],
  'Building Control': ['Map Approval', 'Inspections'],
  Maintenance: ['Repairs', 'Plumbing'],
  Security: ['Gate Operations', 'Patrolling'],
  'Resident Services': ['Complaints', 'Facilitation'],
  'Water Supply': ['Tube Wells', 'Tankers'],
  Sanitation: ['Waste Collection', 'Sewerage'],
  Horticulture: ['Parks', 'Landscaping'],
  'Legal Affairs': ['Litigation', 'Documentation'],
  'HR & Payroll': ['Personnel', 'Attendance', 'Salaries'],
  'Procurement & Inventory': ['Purchasing', 'Stores'],
}
export const methods = ['Manual', 'Self-assignment', 'Round-robin', 'Lowest workload']
export const availability = ['Unknown', 'On duty', 'Off duty', 'Approved leave']
export const stages = ['Open', 'In progress', 'Waiting', 'Approval']
export const levels = ['Supervisor', 'HOD', 'Society Super Admin']
export const includesDept = (p, id) => p?.primary === id || p?.additional.includes(id)
export const leading = (actor, d) =>
  actor.super || d.head === actor.id || (d.cover?.started && d.cover.id === actor.id)
export const officeName = 'Society Super Admin'

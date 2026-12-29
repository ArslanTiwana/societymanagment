export const personnel = ['administrator', 'employee']
export const labels = {
  owner: 'Owner',
  family: 'Family member',
  renter: 'Renter',
  employee: 'Employee',
  administrator: 'Administrator',
}
export const actions = ['View', 'Create', 'Edit', 'Delete', 'Approve', 'Reject', 'Export']
export const special = [
  'Manage staff',
  'Reassign work',
  'Review account log',
  'View land records',
  'View land ownership',
  'View land disputes',
]
export const serviceModules = {
  Complaint: '26',
  Maintenance: '26',
  Invitation: '17',
  'Gate pass': '17',
  Vehicle: '15',
  'Domestic staff': '16',
  Booking: '39',
  'Home visit': '39',
  Bill: '20',
}
export const entryKinds = ['Invitation', 'Gate pass', 'Vehicle', 'Domestic staff']
export const retainKinds = ['Vehicle', 'Domestic staff']
export const residentServices = {
  13: 'Residents and households',
  14: 'Occupancy',
  18: 'Security incidents',
  15: 'Vehicles',
  16: 'Domestic staff',
  17: 'Visitors and gate passes',
  19: 'Emergency directory',
  20: 'Property bills',
  21: 'Payments',
  26: 'Complaints and maintenance',
  38: 'Society announcements',
  39: 'Bookings, events and home services',
}
export function effective(person, roles) {
  const granted = new Set(roles.filter((r) => person.roles.includes(r.id)).flatMap((r) => r.permissions))
  for (const [key, on] of Object.entries(person.overrides)) on ? granted.add(key) : granted.delete(key)
  return [...granted]
}
export function can(user, permission) {
  return user.super || user.permissions?.includes(permission) || false
}
export function active(person) {
  return person?.status === 'active' && Boolean(person?.issued)
}
export function visibleRecord(user, link, record) {
  if (user.kind !== 'renter') return true
  if (record.kind !== 'Bill') return user.id === record.person
  return (
    record.payer === user.id ||
    (record.person === user.id && record.portion && link.portion === record.portion)
  )
}
export function canPay(user, record) {
  return (
    record.kind === 'Bill' &&
    record.paid < record.charge &&
    (user.kind !== 'renter' || record.payer === user.id)
  )
}

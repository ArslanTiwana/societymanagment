export const modules = {
  10: 'Transfers and inheritance',
  11: 'NDC, NOC and certificates',
  12: 'Construction and building control',
  13: 'Residents and households',
  14: 'Rental and occupancy',
  15: 'Vehicles and parking',
  16: 'Domestic staff and workers',
  17: 'Visitors and gates',
  18: 'Security and incidents',
  19: 'Emergency telephone directory',
  20: 'Billing and charges',
  21: 'Payments and collections',
  22: 'Utilities',
  23: 'Outstanding dues and recovery',
  24: 'Accounting and finance',
  25: 'Budgeting',
  26: 'Complaints and requests',
  27: 'Work orders and field teams',
  28: 'Infrastructure and assets',
  29: 'Sanitation and waste',
  30: 'Water supply',
  31: 'Parks and shared spaces',
  32: 'Human resources and payroll',
  33: 'Procurement, vendors and inventory',
  34: 'Projects and development',
  35: 'Fleet and transport',
  36: 'Governance and elections',
  37: 'Legal cases and document archive',
  38: 'Communication and notifications',
  39: 'Community and resident services',
  40: 'Reports, audit and data management',
  '01': 'Platform and society configuration',
  '02': 'Accounts, roles and permissions',
  '03': 'Departments and organization',
  '04': 'Administration dashboard',
  '05': 'Land and master plan',
  '06': 'Property registry',
  '07': 'Membership and ownership',
  '08': 'Booking, files and allotment',
  '09': 'Possession',
}

export const codes = Object.keys(modules).sort()
export const options = {
  '09': { booking: 'Demarcation appointments' },
  15: { parking: 'Parking management' },
  16: { police: 'Police verification' },
  17: { qr: 'QR visitor passes', recurring: 'Recurring invitations' },
  26: { ratings: 'Satisfaction ratings' },
  39: {
    listings: 'Sale and rental listings',
    events: 'Community events',
    reservations: 'Facility reservations',
  },
}
export const ruleNames = {
  calendar: 'Office calendar',
  charges: 'Charges and deadlines',
  applications: 'Application requirements',
  approvals: 'Approval levels',
  complaints: 'Complaint handling',
  properties: 'Property classification',
}
export const defaults = {
  calendar: { open: '09:00', close: '17:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], holidays: [] },
  charges: [{ name: 'Application fee', kind: 'Fee', amount: 0, days: 15 }],
  applications: { requirements: ['Valid membership'], documents: ['Application form'] },
  approvals: [{ role: 'Society Super Admin', limit: 100000 }],
  complaints: { hours: 48, escalate: 24, officer: 'Society Super Admin' },
  properties: {
    levels: ['Block', 'Street', 'Property'],
    categories: ['Residential', 'Commercial'],
    sizes: ['5 marla', '10 marla', '1 kanal'],
    classes: ['Plot', 'House', 'Apartment', 'Shop'],
  },
}
export const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const states = ['Enabled', 'Paused', 'Disabled']
export const brandColors = { accent: '#a94e3b', primary: '#202221' }
export const isApplication = (code) => ['07', '08', '09', '10', '11', '12', '15', '16'].includes(code)

// The originating module owns the decision on each linked application.
export function applicationLink(item) {
  if (item.membership_id) return { route: 'membership/' + item.membership_id, label: 'Review membership' }
  if (item.case_id) return { route: casePaths[item.module] + '/' + item.case_id, label: 'Review application' }
  if (item.booking_id) return { route: 'bookings/' + item.booking_id, label: 'Review booking' }
  return null
}

export const casePaths = { '09': 'possession', 10: 'transfers', 11: 'certificates' }

export const communityPaths = {
  12: 'construction',
  13: 'residents',
  14: 'occupancy',
  15: 'vehicles',
  16: 'workers',
  17: 'visitors',
  18: 'incidents',
  19: 'emergency',
}
Object.assign(casePaths, communityPaths)

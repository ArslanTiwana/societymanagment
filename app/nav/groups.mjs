import { communityNav, available } from '../cases/register'

export const ACCESS_PAGES = [
  'owners',
  'properties',
  'households',
  'employees',
  'roles',
  'departments',
  'requests',
  'audit',
]

export const PIN = [
  { id: 'overview', label: 'Overview' },
  { id: 'work', label: 'Approvals', count: 'approvals' },
  { id: 'complaints', label: 'Complaints', count: 'complaints' },
]

export const SOCIETY = [
  {
    key: 'g-properties',
    label: 'Properties',
    icon: 'properties',
    children: ['land', 'registry', 'bookings', 'possession', 'occupancy'],
  },
  {
    key: 'g-members',
    label: 'Members',
    icon: 'members',
    children: ['membership', 'residents', 'transfers', 'certificates', 'community'],
  },
  {
    key: 'g-billing',
    label: 'Billing & dues',
    icon: 'billing',
    children: ['billing', 'collections'],
  },
  {
    key: 'g-accounts',
    label: 'Accounts',
    icon: 'accounts',
    children: [
      'accounting',
      'owners',
      'properties',
      'households',
      'employees',
      'roles',
      'departments',
      'requests',
      'audit',
    ],
  },
  {
    key: 'g-construction',
    label: 'Construction',
    icon: 'construction',
    children: ['construction', 'projects', 'procurement'],
  },
  {
    key: 'g-maintenance',
    label: 'Maintenance',
    icon: 'maintenance',
    children: ['workorders', 'assets', 'sanitation', 'water', 'facilities', 'fleet'],
  },
  {
    key: 'g-security',
    label: 'Security',
    icon: 'security',
    children: ['vehicles', 'workers', 'visitors', 'incidents', 'emergency', 'legal'],
  },
  {
    key: 'g-hr',
    label: 'HR & payroll',
    icon: 'hr',
    children: ['hr'],
  },
]

export const FOOTER = [
  { id: 'reports', label: 'Reports' },
  {
    key: 'g-modules',
    label: 'All modules',
    icon: 'modules',
    children: ['modules', 'rules', 'administrators', 'history', 'societies'],
  },
  { id: 'settings', label: 'Settings' },
]

export function pageEnabled(society, id, { root = false, allowed } = {}) {
  if (allowed && !allowed.has(id)) return false
  if (id === 'societies') return root
  if (id === 'overview' || id === 'work' || id === 'settings' || id === 'modules' || id === 'rules' || id === 'administrators' || id === 'history')
    return true
  if (ACCESS_PAGES.includes(id)) {
    if (id === 'departments') return society.modules['03'] === 'Enabled'
    return society.modules['02'] === 'Enabled'
  }
  if (id === 'dashboard') return society.modules['04'] === 'Enabled'
  if (id === 'billing') return society.modules['20'] === 'Enabled' || society.modules['22'] === 'Enabled'
  if (id === 'collections') return society.modules['21'] === 'Enabled'
  if (id === 'accounting') return society.modules['24'] === 'Enabled' || society.modules['25'] === 'Enabled'
  if (id === 'complaints') return society.modules['26'] === 'Enabled'
  if (id === 'workorders') return society.modules['27'] === 'Enabled'
  if (id === 'assets') return society.modules['28'] === 'Enabled'
  if (id === 'sanitation') return society.modules['29'] === 'Enabled'
  if (id === 'water') return society.modules['30'] === 'Enabled'
  if (id === 'facilities') return society.modules['31'] === 'Enabled'
  if (id === 'hr') return society.modules['32'] === 'Enabled'
  if (id === 'procurement') return society.modules['33'] === 'Enabled'
  if (id === 'projects') return society.modules['34'] === 'Enabled'
  if (id === 'fleet') return society.modules['35'] === 'Enabled'
  if (id === 'legal') return society.modules['37'] === 'Enabled'
  if (id === 'community') return society.modules['39'] === 'Enabled'
  if (id === 'reports') return society.modules['40'] === 'Enabled'
  if (id === 'land') return society.modules['05'] === 'Enabled'
  if (id === 'registry') return society.modules['06'] === 'Enabled'
  if (id === 'membership') return society.modules['07'] === 'Enabled'
  if (id === 'bookings') return society.modules['08'] === 'Enabled'
  if (id === 'possession') return society.modules['09'] === 'Enabled'
  if (id === 'transfers') return society.modules['10'] === 'Enabled'
  if (id === 'certificates') return society.modules['11'] === 'Enabled'
  return available(society, id) && Object.hasOwn(communityNav, id)
}

export function overviewTarget(society) {
  return society.modules['04'] === 'Enabled' ? 'dashboard' : 'overview'
}

export function isCurrent(page, id) {
  if (id === 'overview') return page === 'overview' || page === 'dashboard'
  return page === id
}

export const GROUPED_IDS = new Set([
  ...PIN.map((p) => p.id),
  'dashboard',
  ...SOCIETY.flatMap((f) => f.children),
  ...FOOTER.flatMap((f) => (f.children ? f.children : [f.id])),
])

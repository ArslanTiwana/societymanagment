'use client'
import { useEffect, useState } from 'react'
import {
  LayoutDashboard,
  ClipboardList,
  MessageSquare,
  House,
  UsersRound,
  Receipt,
  Landmark,
  HardHat,
  Wrench,
  Shield,
  IdCard,
  BarChart3,
  LayoutGrid,
  Settings2,
  ChevronRight,
  Map,
  ContactRound,
  Files,
  KeyRound,
  ArrowRightLeft,
  FileBadge,
  Megaphone,
  Wallet,
  ShieldCheck,
  Network,
  History,
  BriefcaseBusiness,
  BookOpen,
  Building2,
  FolderKanban,
  ShoppingCart,
  Box,
  Trash2,
  Droplets,
  TreePine,
  Truck,
  Car,
  Contact,
  DoorOpen,
  ShieldAlert,
  Phone,
  Scale,
  Layers,
} from 'lucide-react'
import { PIN, SOCIETY, FOOTER, pageEnabled, overviewTarget, isCurrent } from './groups'
import { Tag } from '../kit'

const ICONS = {
  overview: LayoutDashboard,
  work: ClipboardList,
  complaints: MessageSquare,
  properties: House,
  members: UsersRound,
  billing: Receipt,
  accounts: Landmark,
  construction: HardHat,
  maintenance: Wrench,
  security: Shield,
  hr: IdCard,
  reports: BarChart3,
  modules: LayoutGrid,
  settings: Settings2,
  land: Map,
  registry: House,
  bookings: Files,
  possession: KeyRound,
  occupancy: KeyRound,
  membership: ContactRound,
  residents: UsersRound,
  transfers: ArrowRightLeft,
  certificates: FileBadge,
  community: Megaphone,
  collections: Wallet,
  accounting: Landmark,
  owners: UsersRound,
  households: ContactRound,
  employees: BriefcaseBusiness,
  roles: ShieldCheck,
  departments: Network,
  requests: ContactRound,
  audit: History,
  projects: FolderKanban,
  procurement: ShoppingCart,
  workorders: HardHat,
  assets: Box,
  sanitation: Trash2,
  water: Droplets,
  facilities: TreePine,
  fleet: Truck,
  vehicles: Car,
  workers: Contact,
  visitors: DoorOpen,
  incidents: ShieldAlert,
  emergency: Phone,
  legal: Scale,
  rules: BookOpen,
  administrators: ShieldCheck,
  history: History,
  societies: Building2,
  dashboard: LayoutDashboard,
}

const LABELS = {
  land: 'Land & master plan',
  registry: 'Property registry',
  bookings: 'Booking & allotment',
  possession: 'Possession',
  occupancy: 'Occupancy',
  membership: 'Membership',
  residents: 'Residents',
  transfers: 'Transfers',
  certificates: 'Certificates',
  community: 'Community',
  billing: 'Billing & charges',
  collections: 'Payments',
  accounting: 'Accounting',
  owners: 'Owners',
  properties: 'Property access',
  households: 'Family & renters',
  employees: 'Employees',
  roles: 'Roles & permissions',
  departments: 'Departments',
  requests: 'Resident requests',
  audit: 'Account log',
  construction: 'Building control',
  projects: 'Projects',
  procurement: 'Procurement',
  workorders: 'Work orders',
  assets: 'Infrastructure',
  sanitation: 'Sanitation',
  water: 'Water supply',
  facilities: 'Parks',
  fleet: 'Fleet',
  vehicles: 'Vehicles & parking',
  workers: 'Workers',
  visitors: 'Visitors & gates',
  incidents: 'Security incidents',
  emergency: 'Emergency contacts',
  legal: 'Legal archive',
  hr: 'HR & payroll',
  reports: 'Reports',
  modules: 'All modules',
  settings: 'Office settings',
  rules: 'Operating rules',
  administrators: 'Administrators',
  history: 'Change history',
  societies: 'Societies',
  dashboard: 'Administration',
}

function Icon({ id, folder }) {
  const Cmp = ICONS[folder || id] || LayoutDashboard
  return <Cmp size={18} strokeWidth={1.75} />
}

function Leaf({ id, page, go, label, count }) {
  const current = isCurrent(page, id)
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      className={'side-item' + (current ? ' current' : '')}
      onClick={() => go(id)}
    >
      <Icon id={id} />
      <span className="navlabel">{label}</span>
      {count > 0 && <Tag>{count}</Tag>}
    </button>
  )
}

function Folder({ folder, page, go, society, opts, counts }) {
  const kids = folder.children.filter((id) => pageEnabled(society, id, opts))
  if (!kids.length) return null
  const active = kids.includes(page)
  const [open, setOpen] = useState(active)
  useEffect(() => {
    setOpen(active)
  }, [active])
  if (kids.length === 1 && folder.key === 'g-hr') {
    return <Leaf id={kids[0]} page={page} go={go} label={folder.label} />
  }
  return (
    <div className={'nav-folder' + (open ? ' open' : '') + (active ? ' active' : '')}>
      <button
        type="button"
        className={'side-item folder-item' + (active && !kids.includes(page) ? ' current' : '')}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon folder={folder.icon} />
        <span className="navlabel">{folder.label}</span>
        <ChevronRight size={16} className={'folder-chevron' + (open ? ' open' : '')} />
      </button>
      {open && (
        <div className="nav-children">
          {kids.map((id) => (
            <Leaf
              key={id}
              id={id}
              page={page}
              go={go}
              label={LABELS[id] || id}
              count={id === 'work' ? counts.approvals : 0}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function NavTree({ society, page, go, root, allowed, counts = {}, extras = [] }) {
  const opts = { root, allowed }
  const pinOverview = overviewTarget(society)
  return (
    <>
      {PIN.map((item) => {
        if (item.id === 'overview') {
          if (allowed && !allowed.has(pinOverview) && !allowed.has('overview')) return null
          return (
            <Leaf
              key="overview"
              id={pinOverview}
              page={page === 'overview' || page === 'dashboard' ? pinOverview : page}
              go={go}
              label="Overview"
            />
          )
        }
        if (!pageEnabled(society, item.id, opts)) return null
        return (
          <Leaf
            key={item.id}
            id={item.id}
            page={page}
            go={go}
            label={item.label}
            count={item.count ? counts[item.count] : 0}
          />
        )
      })}
      <div className="navlabel-heading">Society</div>
      {SOCIETY.map((folder) => (
        <Folder
          key={folder.key}
          folder={folder}
          page={page}
          go={go}
          society={society}
          opts={opts}
          counts={counts}
        />
      ))}
      <div className="nav-foot-gap">
        {FOOTER.map((item) => {
          if (item.children) {
            return (
              <Folder
                key={item.key}
                folder={item}
                page={page}
                go={go}
                society={society}
                opts={opts}
                counts={counts}
              />
            )
          }
          if (!pageEnabled(society, item.id, opts)) return null
          return <Leaf key={item.id} id={item.id} page={page} go={go} label={item.label} />
        })}
        {extras.map((row) => (
          <Leaf key={row.id} id={row.id} page={page} go={go} label={row.label} />
        ))}
      </div>
    </>
  )
}

export { LABELS }

'use client'
import { ChevronRight, House, UsersRound, ReceiptText, Landmark, HardHat, Wrench, ShieldCheck, BriefcaseBusiness, ChartNoAxesCombined, LayoutGrid } from 'lucide-react'

export const navigationGroups = [
  { title: 'Properties', icon: House, ids: ['land', 'registry', 'bookings', 'possession', 'transfers', 'certificates'] },
  { title: 'Members', icon: UsersRound, ids: ['membership', 'owners', 'households', 'residents', 'occupancy', 'family', 'rentals'] },
  { title: 'Billing & dues', icon: ReceiptText, ids: ['billing', 'payments', 'utilities', 'dues'] },
  { title: 'Accounts & access', icon: Landmark, ids: ['accounts-owners', 'accounts-properties', 'accounts-households', 'accounts-employees', 'accounts-roles', 'accounts-departments', 'accounts-work', 'accounts-requests', 'accounts-audit', 'societies', 'administrators', 'rules', 'history'] },
  { title: 'Construction', icon: HardHat, ids: ['construction'] },
  { title: 'Maintenance', icon: Wrench, ids: ['work', 'requests'] },
  { title: 'Security', icon: ShieldCheck, ids: ['vehicles', 'workers', 'visitors', 'incidents', 'emergency'] },
  { title: 'HR & payroll', icon: BriefcaseBusiness, ids: ['employees', 'departments'] },
  { title: 'Reports', icon: ChartNoAxesCombined, ids: ['reports'] },
  { title: 'All modules', icon: LayoutGrid, ids: ['modules'] },
]

export function GroupedNav({ available, active, render, collapsed = false, expand }) {
  return navigationGroups.map(({ title, icon: Icon, ids }) => {
    const visible = ids.filter((id) => available.includes(id))
    if (!visible.length) return null
    const selected = visible.includes(active)
    if (title === 'All modules') return <div key={title}>{visible.map(render)}</div>
    return (
      <details className="nav-group" key={title + selected} open={selected || undefined}>
        <summary className={'side-item nav-group-heading' + (selected ? ' group-current' : '')} title={title}
          onClick={(event) => { if (collapsed) { event.preventDefault(); expand?.() } }}>
          <Icon size={19} />
          <span className="navlabel">{title}</span>
          <ChevronRight size={15} className="nav-group-chevron" />
        </summary>
        <div className="nav-group-items">{visible.map(render)}</div>
      </details>
    )
  })
}

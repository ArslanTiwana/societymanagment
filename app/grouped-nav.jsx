'use client'
import { ChevronDown, House, UsersRound, Wallet, Wrench, BriefcaseBusiness, LayoutGrid } from 'lucide-react'

export const navigationGroups = [
  { title: 'Properties', icon: House, ids: ['land', 'registry', 'properties', 'bookings', 'possession', 'transfers', 'certificates', 'construction'] },
  { title: 'Members', icon: UsersRound, ids: ['membership', 'owners', 'households', 'residents', 'occupancy', 'family', 'rentals'] },
  { title: 'Billing & dues', icon: Wallet, ids: ['billing', 'payments', 'utilities', 'dues'] },
  { title: 'Operations', icon: Wrench, ids: ['work', 'requests', 'vehicles', 'workers', 'visitors', 'incidents', 'emergency'] },
  { title: 'Administration', icon: BriefcaseBusiness, ids: ['access', 'employees', 'roles', 'departments', 'audit', 'societies', 'administrators', 'rules', 'history'] },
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
          <ChevronDown size={15} className="nav-group-chevron" />
        </summary>
        <div className="nav-group-items">{visible.map(render)}</div>
      </details>
    )
  })
}

'use client'
import { useState } from 'react'
import { Drawer, Line, Toolbar, Panel, Empty, Field } from '../kit'
import { Facts } from '../cases/shared'
import { Pager, pageSize } from '../bookings/common'
import { House, KeyRound } from 'lucide-react'
import { modules } from '../../lib/catalog.mjs'
export function Directory({ ctx: { v, save, busy }, error, notice }) {
  const [q, search] = useState(''),
    [selected, show] = useState(''),
    [page, go] = useState(0)
  const rental = v.code === '14'
  const rows = v.rows.filter((r) =>
    [r.name, r.role, r.address, r.portion, r.state].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  const row = v.rows.find((r) => r.id === selected)
  const state = (r) =>
    r.state === 'active'
      ? r.ends && r.ends < v.day
        ? 'Lease expired'
        : r.starts && r.starts > v.day
          ? 'Upcoming'
          : r.verified
            ? 'Verified'
            : 'Active'
      : r.state
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1))
  return (
    <div className="rg cs">
      <div className="rg-title">
        <div>
          <h1>{modules[v.code]}</h1>
          <small>
            {rows.length} records · {rows.filter((r) => r.state === 'active').length} active links
          </small>
        </div>
        {v.actor.kind === 'owner' && (
          <a className="btn dark" href={rental ? '#rentals' : '#family'}>
            {rental ? 'Manage renters' : 'Manage family'}
          </a>
        )}
      </div>
      {!row && error && <div className="error">{error}</div>}
      <Panel>
        <Toolbar
          placeholder="Search name or address"
          query={q}
          setQuery={(s) => {
            search(s)
            go(0)
          }}
        />
        {rows.slice(at * pageSize, (at + 1) * pageSize).map((r) => (
          <Line
            key={r.id}
            icon={rental ? KeyRound : House}
            title={r.name}
            sub={[r.address, r.portion || r.role, r.ends && 'Until ' + r.ends].filter(Boolean).join(' · ')}
            onClick={() => show(r.id)}
          >
            <span className="rg-state sand">{state(r)}</span>
          </Line>
        ))}
        {!rows.length && <Empty>No matching records.</Empty>}
        <Pager size={rows.length} page={at} set={go} />
      </Panel>
      {row && (
        <Drawer title={row.name} problem={error} close={() => show('')} busy={busy}>
          <div className="case-stack pad">
            {notice && <div role="status">{notice}</div>}
            <Facts
              rows={[
                ['Address', row.address],
                ['Role', row.role],
                ['Status', state(row)],
                rental && ['Portion', row.portion || 'Whole property'],
                rental && ['Lease starts', row.starts],
                rental && ['Lease ends', row.ends || 'Open-ended'],
                !rental && ['Verified', row.verified || 'Pending'],
              ]}
            />
            {v.rights.edit &&
              row.state === 'active' &&
              (rental ? (
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault()
                    save({ id: row.id, op: 'renew', ends: e.currentTarget.elements.ends.value })
                  }}
                >
                  <Field type="date" name="ends" label="New lease end" min={row.ends || v.day} />
                  <button className="btn dark" disabled={busy}>
                    Renew lease
                  </button>
                </form>
              ) : (
                <button
                  className="btn dark"
                  disabled={busy}
                  onClick={() => save({ op: 'verify', id: row.id, person: row.person })}
                >
                  Confirm residency
                </button>
              ))}
          </div>
        </Drawer>
      )}
    </div>
  )
}

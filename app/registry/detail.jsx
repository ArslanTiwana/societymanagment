import { useState, useEffect } from 'react'
import {
  ArrowUpRight,
  Building2,
  MapPinned,
  FileText,
  ChevronRight,
  Plus,
  GitMerge,
  GitFork,
  PenLine,
  House,
  ReceiptText,
} from 'lucide-react'
import { casePaths } from '../../lib/catalog.mjs'
import { Line, Empty, Tag, Panel } from '../kit'
import { amount, shortDate } from '../../lib/registry/options.mjs'

export function State({ p }) {
  const status = p.retired ? 'Retired' : p.status
  const tone = ['Occupied', 'Partly occupied'].includes(status)
    ? 'green'
    : status === 'Vacant plot'
      ? 'sand'
      : status === 'Under construction'
        ? 'orange'
        : 'slate'
  return <span className={'rg-state ' + tone}>{status}</span>
}
function Path({ ctx, id, depth = 0, seen = [] }) {
  const { index, from } = ctx.v
  const p = index.get(id)
  if (!p || seen.includes(id)) return null
  const event = from.get(id)
  return (
    <li>
      <button type="button" className="rg-tree-item" disabled={!depth} onClick={() => ctx.detail(id)}>
        <span>
          <strong>{p.unit || p.location.Property}</strong>
          <small>
            {p.reference}
            {p.retired ? ' · Retired' : ''}
          </small>
        </span>
        {depth > 0 && <ChevronRight size={15} />}
      </button>
      {event && (
        <>
          <small>
            {event.event} · {event.reason}
          </small>
          {depth < 6 ? (
            <ul>
              {event.inputs.map((k) => (
                <Path key={k} id={k} depth={depth + 1} ctx={ctx} seen={[...seen, id]} />
              ))}
            </ul>
          ) : (
            <small>Open this record for earlier history.</small>
          )}
        </>
      )}
    </li>
  )
}
export function BuildingDetail({ ctx, p }) {
  const units = ctx.v.current.filter((x) => x.building === p.id)
  return (
    <div className="rg-detail">
      <div>
        <small>{p.reference}</small>
        <h2>{p.name}</h2>
        <p>{p.address}</p>
      </div>
      <div className="row wrap">
        {ctx.v.rights.create && (
          <button className="btn dark" onClick={() => ctx.open('New unit', { building: p.id, kind: 'Flat' })}>
            <Plus size={15} />
            Add unit
          </button>
        )}
        {ctx.v.rights.edit && (
          <button className="btn" onClick={() => ctx.open('Edit building', p)}>
            Edit building
          </button>
        )}
      </div>
      <Panel title={'Current units · ' + units.length}>
        {units.map((u) => (
          <Line
            key={u.id}
            title={u.unit}
            icon={House}
            sub={[u.reference, u.floor && 'Floor ' + u.floor, ctx.v.people.get(u.holder)?.name]
              .filter(Boolean)
              .join(' · ')}
            onClick={() => ctx.detail(u.id)}
          >
            {u.balance != null ? <strong>{amount(u.balance)}</strong> : null}
          </Line>
        ))}
        {!units.length && <Empty>No units registered in this building.</Empty>}
      </Panel>
    </div>
  )
}
export function Detail({ ctx, p }) {
  const { v, open } = ctx
  const { rights: r, people, index, blocks, from, to } = v
  const building = blocks.get(p.building)
  const [data, set] = useState(null),
    [error, fail] = useState('')
  useEffect(() => {
    const ctrl = new AbortController()
    ctx
      .item(p.id, ctrl.signal)
      .then(set)
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(e.message)
      })
    return () => ctrl.abort()
  }, [p.id, v.version])
  const after = to.get(p.id)
  const active = !p.retired
  return (
    <div className="rg-detail">
      <div className="rg-intro">
        <div className="row between">
          <small>{p.reference}</small>
          <State p={p} />
        </div>
        <h2>{p.unit || p.location.Property}</h2>
        <p>{p.address}</p>
        <div className="row wrap">
          {active && r.edit && (
            <button className="btn dark small" onClick={() => open('Edit property', p)}>
              <PenLine size={15} />
              Edit property
            </button>
          )}
          {active && r.map && (p.shape || r.draw) && (
            <a className="btn small" href={'#land/' + p.id}>
              <MapPinned size={15} />
              {p.shape ? 'Locate on map' : 'Draw boundary'}
            </a>
          )}
        </div>
      </div>
      {r.bookings && data?.booking && (
        <a className="rg-go" href={'#bookings/' + data.booking.id}>
          <FileText size={18} />
          Booking file · {data.booking.reference}
          <ChevronRight size={15} />
        </a>
      )}
      {data?.applications &&
        (data.applications.length > 0 || (active && (r.possession || r.transferCase))) && (
          <Panel title="Applications">
            {data.applications.map((i) => (
              <Line
                key={i.id}
                icon={FileText}
                title={i.reference}
                sub={
                  {
                    '09': 'Possession',
                    10: 'Transfer',
                    11: 'Certificate',
                    12: 'Construction',
                    15: 'Vehicle',
                    16: 'Worker',
                    17: 'Visitor',
                    18: 'Incident',
                  }[i.module] +
                  ' · ' +
                  (i.status === 'Issued' && i.expires && i.expires.slice(0, 10) < v.day
                    ? 'Expired'
                    : i.status)
                }
                onClick={() => {
                  location.hash = casePaths[i.module] + '/' + i.id
                }}
              />
            ))}
            {active && (
              <div className="row wrap pad">
                {r.possession &&
                  !p.inheritance &&
                  !['Road', 'Park', 'Public space'].includes(p.type) &&
                  !data.applications.some((i) => i.module === '09' && (!i.closed_at || i.issued)) && (
                    <a className="btn small" href={'#possession/new/' + p.id}>
                      <Plus size={14} />
                      Start possession
                    </a>
                  )}
                {r.transferCase && !data.applications.some((i) => i.module === '10' && !i.closed_at) && (
                  <a className="btn small" href={'#transfers/new/' + p.id}>
                    <Plus size={14} />
                    {p.inheritance ? 'Start inheritance' : 'Start transfer'}
                  </a>
                )}
              </div>
            )}
          </Panel>
        )}
      {p.retired && (
        <div className="notice">Retired on {shortDate(p.retired)}. This record is kept for history.</div>
      )}
      {building && (
        <button className="rg-go" onClick={() => open('Building details', building)}>
          <Building2 size={18} />
          {building.name} · {p.floor ? 'Floor ' + p.floor : building.reference}
          <ChevronRight size={15} />
        </button>
      )}
      {p.inheritance && <Tag tone="wait">Inheritance pending</Tag>}
      <div className="rg-meta">
        {[
          ['Class', p.kind],
          ['Category', p.type || 'Unclassified'],
          ['Size', p.size || 'Unrecorded'],
          ['Occupied portions', p.occupied == null ? 'Unknown' : p.occupied + ' of ' + p.portions],
        ].map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {active && r.edit && (
        <button className="bare" onClick={() => open('Update occupancy', p)}>
          Update occupancy
        </button>
      )}
      {(from.has(p.id) || after) && (
        <section>
          <h3>Property history</h3>
          {after && (
            <div className="rg-after">
              <small>Result of {after.event.toLowerCase()}</small>
              {after.outputs.map((id) => (
                <button className="bare" key={id} onClick={() => ctx.detail(id)}>
                  {index.get(id)?.address}
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
          )}
          {from.has(p.id) && (
            <>
              <small>Trace original properties</small>
              <ul className="rg-tree">
                <Path ctx={ctx} id={p.id} />
              </ul>
            </>
          )}
        </section>
      )}
      {r.owners && (
        <Panel
          title={p.retired ? 'Owners at retirement' : 'Ownership'}
          action={
            active &&
            r.accounts && (
              <a className="bare" href={ctx.account(p.id)}>
                Manage access <ArrowUpRight size={14} />
              </a>
            )
          }
        >
          {Object.entries(p.shares).map(([id, share]) => (
            <Line
              key={id}
              onClick={r.membership ? () => location.assign('#membership/' + id) : undefined}
              title={people.get(id)?.name || 'Member'}
              sub={[people.get(id)?.login, id === p.holder ? 'Primary owner' : 'Co-owner'].join(' · ')}
            >
              {share / 100}%
            </Line>
          ))}
        </Panel>
      )}
      {!!p.leases?.length && (
        <Panel title="Tenancies">
          {p.leases.map((l) => (
            <Line
              key={l.person}
              title={l.name}
              sub={(l.portion || 'Full property') + ' · ' + l.starts + ' – ' + (l.ends || 'Open-ended')}
            >
              {l.state === 'vacated' ? 'Pending closure' : ''}
            </Line>
          ))}
        </Panel>
      )}
      {error && <div className="error">{error}</div>}
      {!data && !error && <small>Loading linked records…</small>}
      {r.billing && (
        <Panel
          title={'Due · ' + amount(p.balance)}
          action={
            active &&
            r.charge && (
              <button className="bare" onClick={() => open('Issue charge', p)}>
                <Plus size={15} />
                Charge
              </button>
            )
          }
        >
          {data?.bills.map((b) => (
            <Line
              key={b.id}
              icon={ReceiptText}
              title={b.title}
              sub={[b.portion, b.due && 'Due ' + b.due, amount(b.paid) + ' paid of ' + amount(b.charge)]
                .filter(Boolean)
                .join(' · ')}
            >
              {b.charge === b.paid ? 'Paid' : amount(b.charge - b.paid)}
            </Line>
          ))}
          {data && !data.bills.length && <Line title="No bills issued" />}
        </Panel>
      )}
      {!!data?.parcels?.length && (
        <Panel title="Original land">
          {data.parcels.map((x) => (
            <a className="rg-go" key={x.id} href={'#land/' + x.id}>
              <FileText size={16} />
              {x.mouza} · Khasra {x.khasra} · Khewat {x.khewat}
              <ArrowUpRight size={16} />
            </a>
          ))}
        </Panel>
      )}
      {active && r.restructure && (
        <section className="rg-change">
          <h3>Change property boundaries</h3>
          <div className="row wrap">
            <button className="btn small" onClick={() => open('Subdivide property', p)}>
              <GitFork size={16} />
              Subdivide
            </button>
            <button className="btn small" onClick={() => open('Merge properties', p)}>
              <GitMerge size={16} />
              Merge
            </button>
          </div>
        </section>
      )}
      {!!data?.log?.length && (
        <div>
          <h3>Recent activity</h3>
          {data.log.map((l, i) => (
            <div className="rg-log" key={i}>
              <div>
                {l.event}
                <small>{l.reason}</small>
              </div>
              <small>{shortDate(l.recorded_at)}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

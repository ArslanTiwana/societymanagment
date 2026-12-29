import { useState } from 'react'
import {
  Building2,
  UsersRound,
  ReceiptText,
  MessagesSquare,
  ClipboardList,
  ChevronRight,
  ArrowUpRight,
  Settings2,
  BriefcaseBusiness,
  KeyRound,
  FileCheck,
  Landmark,
  HardHat,
  Plug,
  ShoppingCart,
  Files,
  UserRoundPlus,
} from 'lucide-react'
import { Panel, Line, Tag, Table, Empty } from '../kit'
import { widgets, money, fmt } from '../../lib/dashboard/options.mjs'

const icons = [
  UserRoundPlus,
  KeyRound,
  Building2,
  FileCheck,
  HardHat,
  Plug,
  Landmark,
  BriefcaseBusiness,
  ShoppingCart,
  Files,
]
function Amount({ m }) {
  return (
    <b className={'dash-number ' + (m.warning || m.value < 0 ? 'red' : '')}>{fmt(m.value, m.format)}</b>
  )
}
function Item({ ctx, m, icon }) {
  return (
    <Line title={m.label} sub={m.sub} icon={icon} onClick={() => ctx.drill(m)}>
      <Amount m={m} />
    </Line>
  )
}
function Curve({ ctx, items }) {
  const [index, move] = useState(null)
  const lines = ctx.view.charts.collections
  const day = lines[0].points.length - 1,
    sel = Math.min(index ?? day, day)
  const [a, b] = lines.map((l) => l.total)
  const delta = b ? ((a - b) * 100) / b : null
  const top = Math.ceil(Math.max(a, b, 1) / 3000) * 3000
  const x = (i) => (600 * i) / day,
    y = (v) => 138 - (136 * v) / top
  const label = (v) =>
    v >= 1000000 ? Number((v / 1000000).toFixed(2)) + 'M' : v >= 1000 ? v / 1000 + 'k' : v
  return (
    <>
      <div className="dash-chart-total">
        <button
          aria-label="Verified amount for selected dates"
          onClick={() => ctx.drill(items[0])}
          className="stat-number"
        >
          {money(items[0].value)}
        </button>
        {delta != null && (
          <Tag tone={delta >= 0 ? 'ok' : 'fail'}>
            {delta >= 0 ? '+' : ''}
            {delta.toFixed(1)}%
          </Tag>
        )}
        <small>
          Days 1–{day} vs {lines[1].label}
        </small>
      </div>
      <div className="dash-legend">
        {lines.map((l, i) => (
          <button key={i} onClick={() => ctx.drill(items[i + 1])}>
            <i />
            {l.label} <b>{money(l.points[sel])}</b>
          </button>
        ))}
      </div>
      <div className="dash-graph">
        <div className="dash-axis">
          {[3, 2, 1, 0].map((k) => (
            <span key={k}>{label((top * k) / 3)}</span>
          ))}
        </div>
        <div
          className="dash-plot"
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect()
            move(Math.max(0, Math.min(day, Math.round((day * (e.clientX - box.left)) / box.width))))
          }}
          onPointerLeave={() => move(null)}
        >
          <svg viewBox="0 0 600 142" preserveAspectRatio="none" aria-hidden="true">
            {[3, 2, 1, 0].map((k) => (
              <path
                key={k}
                d={'M0 ' + y((top * k) / 3) + 'h600'}
                stroke="var(--line)"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {[1, 0].map((i) => (
              <polyline
                key={i}
                points={lines[i].points.map((v, j) => x(j) + ',' + y(v)).join(' ')}
                stroke={i ? 'var(--stone)' : 'var(--accent)'}
                strokeWidth={i ? 2 : 3}
                fill="none"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path d={'M' + x(sel) + ' 0v142'} stroke="var(--quiet)" strokeDasharray="4 4" />
          </svg>
          <span
            className="dash-marker"
            style={{ left: (sel / day) * 100 + '%', top: (y(lines[0].points[sel]) / 142) * 100 + '%' }}
          />
          <input
            aria-label="Compare cumulative payments by day"
            aria-valuetext={'Day ' + sel + ', ' + money(lines[0].points[sel])}
            type="range"
            min={0}
            max={day}
            value={sel}
            onChange={(e) => move(+e.target.value)}
            onBlur={() => move(null)}
          />
          {index != null && (
            <small
              className="dash-day"
              style={{ left: Math.max(5, Math.min(92, (sel * 100) / day)) + '%' }}
            >
              Day {sel}
            </small>
          )}
        </div>
      </div>
      <div className="dash-days">
        {Array.from({ length: Math.min(7, day + 1) }, (_, i) => (
          <span key={i}>{Math.round((day * i) / Math.min(6, day))}</span>
        ))}
      </div>
      <button
        className="bare dash-more"
        onClick={() => ctx.open('category', 'Collections by charge category', items.slice(3))}
      >
        By charge category <ArrowUpRight size={16} />
      </button>
    </>
  )
}
function Trends({ ctx, items }) {
  const max = Math.max(1, ...items.flatMap((m) => [m.income, m.expenses]))
  return (
    <div className="dash-trends">
      <div className="dash-legend">
        <span>
          <i />
          Income
        </span>
        <span>
          <i />
          Expenses
        </span>
      </div>
      {items.map((m) => (
        <button key={m.key} onClick={() => ctx.drill(m)}>
          <span>{m.label}</span>
          <span className="dash-bars">
            <i style={{ width: (m.income * 100) / max + '%' }} />
            <i style={{ width: (m.expenses * 100) / max + '%' }} />
          </span>
          <span>
            {money(m.income)}
            <small>{money(m.expenses)}</small>
          </span>
        </button>
      ))}
    </div>
  )
}
export function MetricList({ items, ctx }) {
  return items.length ? (
    items.map((m) => (
      <Item
        key={m.key}
        ctx={ctx}
        m={m}
        icon={m.key.startsWith('queue') ? icons[Number(m.key.slice(5))] : null}
      />
    ))
  ) : (
    <Empty>No figures for these filters.</Empty>
  )
}
export function Widget({ ctx, id }) {
  const { view, open, drill, href } = ctx
  const items = view.sections[id],
    first = items[0]
  const [more, toggle] = useState(false)
  const title = widgets[id]
  const browse = (text, target = first) => (
    <button className="bare" onClick={() => drill(target)}>
      {text}
    </button>
  )
  const header = (label, n) => (
    <>
      {label} <Tag tone={n ? 'fail' : ''}>{n}</Tag>
    </>
  )
  if (id === 'totals')
    return (
      <div className="panel metrics dash-totals" style={{ '--n': items.length }}>
        {items.map((m, i) => {
          const Icon = [Building2, UsersRound, ReceiptText, MessagesSquare][i]
          return (
            <button key={m.key} className="metric" onClick={() => drill(m)}>
              <span className="stat-label between">
                {m.label}
                <Icon size={17} />
              </span>
              <strong className="stat-number">{fmt(m.value, m.format)}</strong>
              <small className={m.key === 'open' && view.sections.overdue?.[0].value ? 'red' : ''}>
                {m.sub || 'View matching records'}
              </small>
            </button>
          )
        })}
      </div>
    )
  if (id === 'collections')
    return (
      <Panel title={title} action={browse('View ledger')} className="dash-chart">
        <Curve items={items} ctx={ctx} />
      </Panel>
    )
  if (id === 'approvals') {
    const groups = items.slice(1).sort((a, b) => Number(b.value > 0) - Number(a.value > 0))
    return (
      <Panel
        title={header('Pending approvals', first.value)}
        action={browse('View all')}
        className="dash-approvals"
      >
        <MetricList ctx={ctx} items={more ? groups : groups.slice(0, 5)} />
        {groups.length > 5 && (
          <button className="bare dash-more" onClick={() => toggle(!more)}>
            {more ? 'Show fewer' : 'All ' + groups.length + ' queues'}
          </button>
        )}
      </Panel>
    )
  }
  if (id === 'overdue')
    return (
      <Panel className="dash-full" title={header(title, first.value)} action={browse('View all overdue')}>
        {!first.value ? (
          <Empty>No overdue complaints.</Empty>
        ) : (
          <Table
            headers={[
              'Ticket',
              'Issue',
              'Location',
              ...(view.multi ? ['Department'] : []),
              'Overdue by',
              'Status',
              'Action',
            ]}
          >
            {first.preview.map((r) => (
              <tr key={r.id}>
                <td>#{r.id}</td>
                <td>
                  <b>{r.title.split(' · ')[0]}</b>
                </td>
                <td>{r.location}</td>
                {view.multi ? <td>{r.department}</td> : null}
                <td className="red">
                  {r.delay >= 24 ? Math.floor(r.delay / 24) + 'd ' + (r.delay % 24) + 'h' : r.delay + 'h'}
                </td>
                <td>
                  <Tag tone={r.value === 'In progress' ? 'ok' : 'wait'}>{r.value}</Tag>
                </td>
                <td>
                  <a className="bare" href={href(r.link)}>
                    Open <ChevronRight size={14} />
                  </a>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    )
  if (id === 'activity')
    return (
      <Panel title={title} action={<small>Last 6 months</small>}>
        <Trends ctx={ctx} items={items} />
      </Panel>
    )
  if (id === 'development')
    return (
      <Panel
        title={title}
        action={
          view.infrastructure && (
            <button className="bare" onClick={() => open('readings', 'Infrastructure progress')}>
              <Settings2 size={15} /> Configure
            </button>
          )
        }
      >
        {items.map((m) => (
          <button className="dash-progress" key={m.key} onClick={() => drill(m)}>
            <span className="between">
              <b>{m.label}</b>
              <Amount m={m} />
            </span>
            <span className="dash-track">
              <i style={{ width: (m.value || 0) + '%' }} />
            </span>
            <small className={m.warning ? 'red' : ''}>{m.sub}</small>
          </button>
        ))}
        {view.sections.properties && (
          <MetricList
            ctx={ctx}
            items={view.sections.properties.filter((m) =>
              ['occupancy', 'partial', 'portions'].includes(m.key),
            )}
          />
        )}
      </Panel>
    )
  if (id === 'alerts')
    return (
      <Panel
        title={header(title, first.value)}
        action={
          view.canAlert && (
            <button className="bare" onClick={() => open('alert', 'New dashboard alert')}>
              New alert
            </button>
          )
        }
      >
        {first.value ? (
          <>
            {first.preview.map((r, i) => (
              <Line key={i} onClick={() => drill(first)} title={r.title} sub={r.sub} />
            ))}
            <div className="dash-more">{browse('Manage alerts')}</div>
          </>
        ) : (
          <Empty>No active alerts.</Empty>
        )}
      </Panel>
    )
  return (
    <Panel
      title={title}
      action={
        id === 'finance' && (view.actions.finance || view.actions.budget) ? (
          <button className="bare" onClick={() => open('entry', 'New reporting entry')}>
            Add entry
          </button>
        ) : id === 'billing' && items.some((m) => m.key === 'duesGroups') ? (
          <button className="bare" onClick={() => drill(items.find((m) => m.key === 'duesGroups'))}>
            Explore dues
          </button>
        ) : null
      }
    >
      <MetricList ctx={ctx} items={more ? items : items.slice(0, 7)} />
      {items.length > 7 && (
        <button className="bare dash-more" onClick={() => toggle(!more)}>
          {more ? 'Show fewer' : 'Show all ' + items.length}
        </button>
      )}
    </Panel>
  )
}

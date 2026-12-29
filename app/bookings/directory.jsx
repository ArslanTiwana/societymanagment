import { useState } from 'react'
import {
  BadgeCheck,
  ChevronRight,
  Clock3,
  Download,
  FileClock,
  Files,
  Folder,
  LandPlot,
  Plus,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react'
import { Table, Toolbar, Panel, Empty } from '../kit'
import { contains, day, money, pageSize, Pager, State, workbook } from './common'

const summaries = [
  ['Booking files', Files, 'Files', {}],
  ['Awaiting review', FileClock, 'Files', { status: 'Pending' }],
  ['Allotted plots', BadgeCheck, 'Allotments', {}],
  ['Overdue files', Clock3, 'Files', { payment: 'Overdue' }],
]
const tabs = ['Files', 'Payment plans', 'Allotments']
const payment = (f) =>
  !['Booked', 'Allotted'].includes(f.status)
    ? '—'
    : !f.balance
      ? 'Settled'
      : f.overdue
        ? 'Overdue'
        : f.due
          ? 'Due today'
          : 'On schedule'

function FileRows({ ctx, rows, assigned }) {
  const { v } = ctx
  return (
    <Table
      headers={
        assigned
          ? ['File', 'Holder', 'Plot', 'Method', 'Allotted', '']
          : ['File', 'Holder', 'Total / paid', 'Balance', 'Status', '']
      }
    >
      {rows.map((f) => {
        const user = v.people.get(f.holder),
          plot = v.properties.get(f.property)
        const active = ['Booked', 'Allotted'].includes(f.status)
        return (
          <tr key={f.id}>
            <td>
              <button className="rg-label" onClick={() => ctx.view(f)}>
                <span className={'rg-symbol ' + (assigned ? 'plot' : '')}>
                  {assigned ? <LandPlot size={17} /> : <Folder size={17} />}
                </span>
                <span>
                  <b>{f.reference}</b>
                  <small>
                    {f.size} · {f.category}
                  </small>
                </span>
              </button>
            </td>
            <td>
              <span>{user?.name || '—'}</span>
              <small>{user?.login}</small>
            </td>
            {assigned ? (
              <td>
                <span>{plot?.reference || 'Assigned'}</span>
                <small>{plot?.address}</small>
              </td>
            ) : (
              <td>
                <span className="bk-number">{money(f.total)}</span>
                {active ? <small>{money(f.paid)} paid</small> : <small>{day(f.booked)}</small>}
              </td>
            )}
            {assigned ? (
              <td>
                <span>{f.method}</span>
                <small>{f.decision}</small>
              </td>
            ) : (
              <td>
                {active ? <span className="bk-number">{money(f.balance)}</span> : '—'}
                {active && (
                  <small className={f.overdue ? 'bk-late' : ''}>
                    {f.overdue
                      ? money(f.overdue) + ' overdue'
                      : f.nextDue
                        ? 'Due ' + day(f.nextDue)
                        : payment(f)}
                  </small>
                )}
              </td>
            )}
            {assigned ? (
              <td>{day(f.allotted)}</td>
            ) : (
              <td>
                <State>{f.status}</State>
              </td>
            )}
            <td>
              <button className="bare" onClick={() => ctx.view(f)}>
                {f.status === 'Pending' ? 'Review' : 'View'}
                <ChevronRight size={15} />
              </button>
            </td>
          </tr>
        )
      })}
    </Table>
  )
}
function Plans({ ctx, rows }) {
  return (
    <Table headers={['Plan', 'Total', 'Down payment', 'Installments', 'Status', '']}>
      {rows.map((p) => (
        <tr key={p.id}>
          <td>
            <button className="rg-label" onClick={() => ctx.open('Plan details', { plan: p })}>
              <b>{p.name}</b>
            </button>
          </td>
          <td>{money(p.total)}</td>
          <td>{money(p.down)}</td>
          <td>
            <span>{p.count}</span>
            <small>{p.interval === 1 ? 'Monthly' : 'Every ' + p.interval + ' months'}</small>
          </td>
          <td>
            <State>{p.archived ? 'Archived' : 'Active'}</State>
          </td>
          <td>
            <button className="bare" onClick={() => ctx.open('Plan details', { plan: p })}>
              View
              <ChevronRight size={15} />
            </button>
          </td>
        </tr>
      ))}
    </Table>
  )
}
async function exportRows(ctx, rows) {
  const { v, tab, slug } = ctx
  const plans = tab === 'Payment plans',
    assigned = tab === 'Allotments'
  const columns = plans
    ? [
        'Plan',
        'Total (PKR)',
        'Down payment (PKR)',
        'Installments',
        'Interval (months)',
        'Late fee (PKR)',
        'Grace days',
        'Status',
      ]
    : [
        'File reference',
        'Booked',
        'Holder',
        'Membership',
        'Category',
        'Size',
        ...(assigned
          ? ['Plot', 'Address', 'Method', 'Decision', 'Allotted']
          : [
              'Status',
              'Plan',
              'Total (PKR)',
              'Paid (PKR)',
              'Late fees (PKR)',
              'Balance (PKR)',
              'Overdue (PKR)',
              'Next due',
            ]),
      ]
  const sheet = rows.map((f) => {
    if (plans)
      return [
        f.name,
        f.total,
        f.down,
        f.count,
        f.interval,
        f.late,
        f.grace,
        f.archived ? 'Archived' : 'Active',
      ]
    const holder = v.people.get(f.holder),
      plot = v.properties.get(f.property)
    const active = ['Booked', 'Allotted'].includes(f.status)
    return [
      f.reference,
      f.booked,
      holder?.name || '',
      holder?.login || '',
      f.category,
      f.size,
      ...(assigned
        ? [plot?.reference || '', plot?.address || '', f.method, f.decision, f.allotted]
        : [
            f.status,
            f.plan.name || v.templates.get(f.planId)?.name || '',
            f.total,
            ...(active ? [f.paid, f.late, f.balance, f.overdue, f.nextDue || ''] : ['', '', '', '', '']),
          ]),
    ]
  })
  await workbook(slug + '-' + tab.toLowerCase().replace(' ', '-'), tab, columns, sheet)
}
export function Directory({ ctx, pending }) {
  const { v, tab } = ctx
  const [q, find] = useState(''),
    [filters, setFilters] = useState(pending && tab === 'Files' ? { status: 'Pending' } : {}),
    [page, set] = useState(0),
    [more, toggle] = useState(false),
    [sort, order] = useState('Default'),
    [working, load] = useState(false)
  const plans = tab === 'Payment plans',
    assigned = tab === 'Allotments'
  const counts = [
    v.files.length,
    v.files.filter((f) => f.status === 'Pending').length,
    v.files.filter((f) => f.status === 'Allotted').length,
    v.files.filter((f) => payment(f) === 'Overdue').length,
  ]
  function choose(next, values = {}) {
    ctx.switchTo(next)
    find('')
    setFilters(values)
    set(0)
    toggle(false)
    order('Default')
  }
  const filtered = plans
    ? v.plans.filter(
        (p) =>
          contains(q, p.name) && (!filters.state || (p.archived ? 'Archived' : 'Active') === filters.state),
      )
    : v.files.filter((f) => {
        if (assigned && f.status !== 'Allotted') return false
        if (
          (filters.status && f.status !== filters.status) ||
          (filters.category && f.category !== filters.category) ||
          (filters.payment && filters.payment !== payment(f)) ||
          (filters.method && filters.method !== f.method) ||
          (filters.plan && filters.plan !== f.planId)
        )
          return false
        const user = v.people.get(f.holder),
          plot = v.properties.get(f.property)
        return contains(
          q,
          f.reference,
          user?.name,
          user?.login,
          plot?.reference,
          plot?.address,
          f.decision,
          f.size,
          f.category,
          f.plan?.name,
        )
      })
  if (sort === 'Reference')
    filtered.sort((a, b) => a.reference.localeCompare(b.reference, 'en', { numeric: true }))
  if (sort === 'Name') filtered.sort((a, b) => a.name.localeCompare(b.name))
  if (sort === 'Amount') filtered.sort((a, b) => b.total - a.total)
  if (sort === 'Overdue')
    filtered.sort(
      (a, b) => (payment(b) === 'Overdue' ? b.overdue : 0) - (payment(a) === 'Overdue' ? a.overdue : 0),
    )
  if (sort === 'Default' && !plans)
    filtered.sort((a, b) =>
      assigned ? b.allotted.localeCompare(a.allotted) : b.booked.localeCompare(a.booked),
    )
  const selected = Object.keys(filters).filter((k) => filters[k])
  const i = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1))
  const displayed = filtered.slice(i * pageSize, (i + 1) * pageSize)
  const filter = (label, k, values) => (
    <label className="field">
      {label}
      <select
        value={filters[k] || ''}
        onChange={(e) => {
          setFilters({ ...filters, [k]: e.target.value })
          set(0)
        }}
      >
        <option value="">All</option>
        {values.map((x) =>
          typeof x === 'string' ? (
            <option key={x}>{x}</option>
          ) : (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ),
        )}
      </select>
    </label>
  )
  const activePlan = v.plans.some((p) => !p.archived)
  return (
    <div className="rg bk">
      <div className="rg-title">
        <div>
          <h1>Booking &amp; allotment</h1>
          <small>
            {ctx.name} · {v.plans.filter((p) => !p.archived).length} active payment{' '}
            {v.plans.filter((p) => !p.archived).length === 1 ? 'plan' : 'plans'}
          </small>
        </div>
        <div className="row wrap">
          {v.rights.allot && (
            <button className="btn" onClick={() => ctx.open('Import ballot results')}>
              <Upload size={16} />
              Import ballot results
            </button>
          )}
          {v.rights.plan && (
            <button className={'btn ' + (plans ? 'dark' : '')} onClick={() => ctx.open('New plan')}>
              <Plus size={16} />
              New plan
            </button>
          )}
          {v.rights.create && (
            <button className={'btn ' + (!plans ? 'dark' : '')} onClick={() => ctx.open('New booking')}>
              <Plus size={16} />
              New booking
            </button>
          )}
        </div>
      </div>
      <div className="rg-totals">
        {summaries.map(([title, Icon, next, values], index) => (
          <button
            key={title}
            aria-pressed={
              tab === next &&
              selected.length === Object.keys(values).length &&
              Object.entries(values).every(([k, v]) => filters[k] === v)
            }
            onClick={() => choose(next, values)}
          >
            <span className="rg-symbol">
              <Icon size={20} />
            </span>
            <span>
              <small>{title}</small>
              <strong>{counts[index]}</strong>
            </span>
          </button>
        ))}
      </div>
      <div className="rg-tabs">
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => choose(t)}>
            {t}
          </button>
        ))}
      </div>
      <Panel className="rg-table">
        <Toolbar
          query={q}
          setQuery={(value) => {
            find(value)
            set(0)
          }}
          placeholder={
            plans ? 'Search plans' : assigned ? 'Search file, holder or plot' : 'Search file or holder'
          }
        >
          <button className="btn" aria-expanded={more} onClick={() => toggle(!more)}>
            <SlidersHorizontal size={16} />
            Filters{selected.length ? ' · ' + selected.length : ''}
          </button>
          <select
            className="rg-sort"
            aria-label="Sort records"
            value={sort}
            onChange={(e) => {
              order(e.target.value)
              set(0)
            }}
          >
            <option value="Default">{plans ? 'Default order' : 'Newest first'}</option>
            {plans ? (
              <option value="Name">Plan name</option>
            ) : (
              <option value="Reference">File reference</option>
            )}
            <option value="Amount">Highest total</option>
            {!plans && <option value="Overdue">Most overdue</option>}
          </select>
          {v.rights.export && (
            <button
              className="ico outline"
              aria-label="Export results"
              title="Export results"
              disabled={!filtered.length || working}
              onClick={async () => {
                load(true)
                try {
                  await exportRows(ctx, filtered)
                } catch (e) {
                  ctx.fail('Could not export results. ' + e.message)
                } finally {
                  load(false)
                }
              }}
            >
              <Download size={17} />
            </button>
          )}
        </Toolbar>
        {more && (
          <div className="rg-controls">
            {plans ? (
              filter('Status', 'state', ['Active', 'Archived'])
            ) : (
              <>
                {assigned
                  ? filter('Method', 'method', ['Manual', 'External ballot'])
                  : filter('Status', 'status', ['Pending', 'Rejected', 'Booked', 'Allotted'])}
                {filter('Category', 'category', [
                  ...new Set([...v.categories, ...v.files.map((f) => f.category)]),
                ])}
                {filter('Payments', 'payment', ['Settled', 'On schedule', 'Due today', 'Overdue'])}
                {filter('Plan', 'plan', v.plans)}
              </>
            )}
          </div>
        )}
        {(selected.length > 0 || q) && (
          <div className="rg-applied">
            <span>
              {filtered.length} {filtered.length === 1 ? 'match' : 'matches'}
              {selected.map((k) => ' · ' + (k === 'plan' ? v.templates.get(filters[k])?.name : filters[k]))}
            </span>
            <button className="bare" onClick={() => choose(tab)}>
              Clear
              <X size={14} />
            </button>
          </div>
        )}
        {displayed.length ? (
          plans ? (
            <Plans ctx={ctx} rows={displayed} />
          ) : (
            <FileRows ctx={ctx} rows={displayed} assigned={assigned} />
          )
        ) : (
          <Empty>
            {q || selected.length
              ? 'No records match these filters.'
              : assigned
                ? 'No plots allotted yet.'
                : plans || !activePlan
                  ? 'Create your first payment plan to begin.'
                  : 'No bookings yet.'}
          </Empty>
        )}
        <Pager size={filtered.length} page={i} set={set} />
      </Panel>
    </div>
  )
}

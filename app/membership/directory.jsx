import { useState } from 'react'
import {
  UserRound,
  Building2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileClock,
  Fingerprint,
  Handshake,
  House,
  Landmark,
  Plus,
  SlidersHorizontal,
  Settings2,
  UsersRound,
  X,
} from 'lucide-react'
import { date, Table, Empty, Panel, Toolbar } from '../kit'

const pageSize = 12
const memberTypes = ['Individual', 'Company', 'Organization']
const types = { Individual: UserRound, Company: Building2, Organization: Landmark }
export function SymbolMark({ type }) {
  const Icon = types[type] || House
  return (
    <span
      className={'rg-symbol ' + (type === 'Company' ? 'building' : type === 'Organization' ? 'plot' : '')}
    >
      <Icon size={18} />
    </span>
  )
}
export function Status({ value }) {
  const tone =
    {
      Approved: 'green',
      Pending: 'sand',
      Rejected: 'orange',
      Active: 'green',
      Suspended: 'orange',
      Retired: '',
      Inheritance: 'sand',
    }[value] || ''
  return <span className={'rg-state ' + tone}>{value}</span>
}
export function account(m) {
  if (!m.issued) return 'Not issued'
  const s = m.accountStatus || 'active'
  return s[0].toUpperCase() + s.slice(1)
}
const state = (p) => (p.retired ? 'Retired' : p.inheritance ? 'Inheritance' : 'Current')
const count = (n) => n + ' ' + (n === 1 ? 'holding' : 'holdings')
const summary = (registry) => [
  ['Registered members', UsersRound, 'Members', {}],
  ['Awaiting review', FileClock, 'Applications', { status: 'Pending' }],
  ...(registry
    ? [
        ['Joint holdings', Handshake, 'Ownership', { form: 'Joint' }],
        ['Without property', UserRound, 'Members', { holdings: 'None' }],
      ]
    : [
        ['Companies', Building2, 'Members', { type: 'Company' }],
        ['Organizations', Landmark, 'Members', { type: 'Organization' }],
      ]),
]
const tabs = ['Members', 'Applications', 'Ownership']
function Pager({ size, page, set }) {
  return (
    <div className="rg-page">
      <small>
        {size ? page * pageSize + 1 : 0}–{Math.min((page + 1) * pageSize, size)} of {size}
      </small>
      {size > pageSize && (
        <div className="row">
          <button
            className="ico outline"
            disabled={!page}
            onClick={() => set(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {page + 1} / {Math.ceil(size / pageSize)}
          </span>
          <button
            className="ico outline"
            disabled={(page + 1) * pageSize >= size}
            onClick={() => set(page + 1)}
            aria-label="Next page"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  )
}
function TableBody({ ctx, rows, tab }) {
  const { v } = ctx
  if (!rows.length)
    return <Empty>No {tab === 'Ownership' ? 'holdings' : tab.toLowerCase()} match this view.</Empty>
  if (tab === 'Ownership') {
    return (
      <Table headers={['Holding', 'Primary owner', 'Share', 'Owners', 'Status', '']}>
        {rows.map((p) => {
          const holder = v.people.get(p.holder)
          return (
            <tr key={p.id}>
              <td>
                <button className="rg-label" onClick={() => ctx.holding(p)}>
                  <SymbolMark />
                  <span>
                    <b>{p.address}</b>
                    <small>{p.reference}</small>
                  </span>
                </button>
              </td>
              <td>
                <span>
                  {holder?.name}
                  <small>{holder?.login}</small>
                </span>
              </td>
              <td>{p.shares[p.holder] / 100}%</td>
              <td>{Object.keys(p.shares).length}</td>
              <td>
                <Status value={state(p)} />
              </td>
              <td>
                <button className="bare" onClick={() => ctx.holding(p)}>
                  View <ChevronRight size={15} />
                </button>
              </td>
            </tr>
          )
        })}
      </Table>
    )
  }
  const approved = tab === 'Members'
  return (
    <Table
      headers={[
        approved ? 'Member' : 'Applicant',
        approved ? 'Membership no.' : 'Submitted',
        'Identity',
        approved && v.rights.registry ? 'Holdings' : 'Type',
        approved ? 'Portal access' : 'Decision',
        '',
      ]}
    >
      {rows.map((m) => (
        <tr key={m.id}>
          <td>
            <button className="rg-label" onClick={() => ctx.view(m)}>
              <SymbolMark type={m.type} />
              <span>
                <b>{m.name}</b>
                <small>{approved ? m.type : m.phone || m.email || ''}</small>
              </span>
            </button>
          </td>
          <td>{approved ? m.login : date(m.created)}</td>
          <td>
            {m.idType ? (
              <span>
                {m.idType}
                <small>{m.masked}</small>
              </span>
            ) : (
              <span className="mb-missing">Not recorded</span>
            )}
          </td>
          <td>{approved && v.rights.registry ? m.holdings.length : m.type}</td>
          <td>
            <Status value={approved ? account(m) : m.status} />
          </td>
          <td>
            <button className="bare" onClick={() => ctx.view(m)}>
              {m.status === 'Pending' ? 'Review' : 'View'} <ChevronRight size={15} />
            </button>
          </td>
        </tr>
      ))}
    </Table>
  )
}
async function exportList(ctx, tab, rows) {
  const { default: write } = await import('write-excel-file/browser')
  const includeProperties = ctx.v.rights.registry && tab === 'Members'
  const header =
    tab === 'Ownership'
      ? [
          'Property reference',
          'Address',
          'Primary owner',
          'Membership no.',
          'Primary share (%)',
          'Owner count',
          'Status',
        ]
      : [
          'Name',
          'Type',
          'Membership no.',
          'Decision',
          'Created',
          'Approved',
          'ID type',
          'Masked ID',
          ...(includeProperties ? ['Current holdings'] : []),
          'Portal access',
        ]
  const body = rows.map((m) => {
    if (tab === 'Ownership') {
      const owner = ctx.v.people.get(m.holder)
      return [
        m.reference,
        m.address,
        owner?.name || '',
        owner?.login || '',
        m.shares[m.holder] / 100,
        Object.keys(m.shares).length,
        state(m),
      ]
    }
    return [
      m.name,
      m.type,
      m.login || '',
      m.status,
      date(m.created),
      m.approved ? date(m.approved) : '',
      m.idType || '',
      m.masked || '',
      ...(includeProperties ? [m.holdings.length] : []),
      m.login ? account(m) : '',
    ]
  })

  const head = header.map((value) => ({
    value,
    fontWeight: 'bold',
    color: '#FFFFFF',
    backgroundColor: '#292B2A',
  }))
  await write([head, ...body], {
    sheet: tab,
    columns: header.map((v) => ({ width: v === 'Address' ? 50 : v === 'Name' ? 32 : 23 })),
    stickyRows: 1,
  }).toFile(ctx.slug + '-' + tab.toLowerCase() + '.xlsx')
}
export function Directory({ ctx, initial }) {
  const { v } = ctx
  const registry = v.rights.registry
  const start =
    ['applications', 'new', 'pending'].includes(initial) ||
    (v.people.get(initial)?.status && v.people.get(initial).status !== 'Approved')
      ? 'Applications'
      : initial === 'ownership' && registry
        ? 'Ownership'
        : 'Members'
  const [tab, tabTo] = useState(start),
    [query, find] = useState(''),
    [filters, pick] = useState(initial === 'pending' ? { status: 'Pending' } : {}),
    [more, toggle] = useState(false),
    [order, sort] = useState('default'),
    [page, set] = useState(0),
    [loading, download] = useState(false)
  const approved = tab === 'Members',
    ownership = tab === 'Ownership'
  const counts = [
    v.approved.length,
    v.applications.filter((m) => m.status === 'Pending').length,
    registry
      ? v.properties.filter((p) => !p.retired && Object.keys(p.shares).length > 1).length
      : v.approved.filter((m) => m.type === 'Company').length,
    registry
      ? v.approved.filter((m) => !m.holdings.length).length
      : v.approved.filter((m) => m.type === 'Organization').length,
  ]
  function switchTo(next, choices = {}) {
    tabTo(next)
    find('')
    pick(choices)
    sort('default')
    toggle(false)
    set(0)
  }
  const terms = query.trim().toLowerCase().split(/\s+/)
  const has = (fields) => {
    const text = fields.filter(Boolean).join(' ').toLowerCase()
    return terms.every((t) => text.includes(t))
  }
  const source = ownership ? v.properties : approved ? v.approved : v.applications
  const rows = source.filter((m) => {
    if (ownership) {
      if (!filters.status && m.retired) return false
      if (filters.status && filters.status !== 'All records' && state(m) !== filters.status) return false
      const ids = Object.keys(m.shares)
      if (filters.form && (ids.length === 1 ? 'Sole' : 'Joint') !== filters.form) return false
      return has([
        m.reference,
        m.address,
        ...ids.flatMap((id) => [v.people.get(id)?.name, v.people.get(id)?.login]),
      ])
    }
    if (
      (filters.type && m.type !== filters.type) ||
      (filters.status && m.status !== filters.status) ||
      (filters.portal && account(m) !== filters.portal)
    )
      return false
    if (filters.holdings && (m.holdings.length ? 'With property' : 'None') !== filters.holdings)
      return false
    if (filters.idType && (m.idType || 'Not recorded') !== filters.idType) return false
    return has([m.name, m.login, m.phone, m.email, m.masked])
  })
  const az = (a, b) => a.localeCompare(b, 'en', { numeric: true })
  if (order === 'default' && ownership) rows.sort((a, b) => Number(!!a.retired) - Number(!!b.retired))
  if (order === 'alphabetical')
    rows.sort((a, b) => az(ownership ? a.address : a.name, ownership ? b.address : b.name))
  if (order === 'membership') rows.sort((a, b) => az(a.login, b.login))
  if (order === 'holdings') rows.sort((a, b) => b.holdings.length - a.holdings.length)
  if (order === 'oldest') rows.sort((a, b) => new Date(a.created) - new Date(b.created))
  const index = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1))
  const active = Object.entries(filters).filter(([, value]) => value)
  function select(label, key, values, all = 'All') {
    return (
      <label className="field">
        {label}
        <select
          value={filters[key] || ''}
          onChange={(e) => {
            pick({ ...filters, [key]: e.target.value })
            set(0)
          }}
        >
          <option value="">{all}</option>
          {values.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <div className="rg mb">
      <div className="rg-title">
        <div>
          <h1>Membership &amp; ownership</h1>
          <small>
            {ctx.name}
            {registry ? ' · ' + count(v.properties.filter((p) => !p.retired).length) : ''}
          </small>
        </div>
        <div className="row wrap">
          {v.rights.numbers && (
            <a
              href={ctx.account('numbering')}
              className="ico outline mb-number"
              title="Numbering rules"
              aria-label="Numbering rules"
            >
              <Settings2 size={17} />
            </a>
          )}
          {(v.rights.create || v.rights.edit) && (
            <button className="btn" onClick={() => ctx.open('Check identity')}>
              <Fingerprint size={17} />
              Check identity
            </button>
          )}
          {v.rights.create && (
            <button className="btn dark" onClick={() => ctx.open('New application')}>
              <Plus size={16} />
              New application
            </button>
          )}
        </div>
      </div>
      <div className="rg-totals">
        {summary(registry).map(([label, Icon, t, choices], i) => (
          <button
            key={label}
            aria-pressed={
              tab === t &&
              active.length === Object.keys(choices).length &&
              Object.entries(choices).every(([k, x]) => filters[k] === x)
            }
            onClick={() => switchTo(t, choices)}
          >
            <span className="rg-symbol">
              <Icon size={19} />
            </span>
            <span>
              <small>{label}</small>
              <strong>{counts[i]}</strong>
            </span>
          </button>
        ))}
      </div>
      <div className="rg-tabs">
        {tabs
          .filter((t) => registry || t !== 'Ownership')
          .map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => switchTo(t)}>
              {t}
              {t === 'Applications' && counts[1] > 0 && <span className="mb-count">{counts[1]}</span>}
            </button>
          ))}
      </div>
      <Panel className="rg-table">
        <Toolbar
          query={query}
          setQuery={(s) => {
            find(s)
            set(0)
          }}
          placeholder={ownership ? 'Search holdings' : approved ? 'Search members' : 'Search applicants'}
        >
          <button className="btn" aria-expanded={more} onClick={() => toggle(!more)}>
            <SlidersHorizontal size={16} />
            Filters {active.length || ''}
          </button>
          <select
            className="rg-sort"
            aria-label="Sort by"
            value={order}
            onChange={(e) => {
              sort(e.target.value)
              set(0)
            }}
          >
            <option value="default">{ownership ? 'Current first' : 'Newest first'}</option>
            <option value="alphabetical">{ownership ? 'Address A–Z' : 'Name A–Z'}</option>
            {approved && <option value="membership">Membership no.</option>}
            {approved && registry && <option value="holdings">Most holdings</option>}
            {!ownership && <option value="oldest">Oldest first</option>}
          </select>
          {v.rights.export && (
            <button
              className="ico outline"
              title="Export results"
              aria-label="Export results"
              disabled={!rows.length || loading}
              onClick={async () => {
                download(true)
                try {
                  await exportList(ctx, tab, rows)
                } catch (e) {
                  ctx.fail('Export failed. ' + e.message)
                } finally {
                  download(false)
                }
              }}
            >
              <Download size={17} />
            </button>
          )}
        </Toolbar>
        {more && (
          <div className="rg-controls">
            {ownership ? (
              <>
                {select('Ownership', 'form', ['Sole', 'Joint'])}
                {select(
                  'Status',
                  'status',
                  ['Current', 'Inheritance', 'Retired', 'All records'],
                  'Active holdings',
                )}
              </>
            ) : (
              <>
                {select('Type', 'type', memberTypes)}
                {select('Identity', 'idType', [
                  'CNIC',
                  'NICOP',
                  'Passport',
                  'Registration',
                  'Not recorded',
                ])}
                {approved ? (
                  <>
                    {registry && select('Holdings', 'holdings', ['With property', 'None'])}
                    {select('Portal access', 'portal', [...new Set(v.approved.map(account))])}
                  </>
                ) : (
                  select('Decision', 'status', ['Pending', 'Rejected'])
                )}
              </>
            )}
          </div>
        )}
        {(!!active.length || query) && (
          <div className="rg-applied">
            <span>
              {rows.length} {rows.length === 1 ? 'match' : 'matches'}
              {active.map(([k, f]) => ' · ' + (k === 'holdings' && f === 'None' ? 'Without property' : f))}
            </span>
            <button className="bare" onClick={() => switchTo(tab)}>
              Clear <X size={13} />
            </button>
          </div>
        )}
        <TableBody ctx={ctx} rows={rows.slice(index * pageSize, index * pageSize + pageSize)} tab={tab} />
        <Pager size={rows.length} page={index} set={set} />
      </Panel>
    </div>
  )
}

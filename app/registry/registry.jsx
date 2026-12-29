'use client'
import { useState, useEffect } from 'react'
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileUp,
  House,
  LandPlot,
  MapPinned,
  Plus,
  SlidersHorizontal,
  Store,
  Layers3,
  GitFork,
  GitMerge,
  X,
} from 'lucide-react'
import { Panel, Empty, Drawer, Table, Toolbar } from '../kit'
import { request } from '../land/plans'
import { amount, shortDate } from '../../lib/registry/options.mjs'
import { BuildingForm, PropertyForm, Occupancy, Charge, Restructure } from './forms'
import { Detail, BuildingDetail, State } from './detail'
import { ImportForm, extract } from './excel'

function prepare(v) {
  v.people = new Map(v.members.map((p) => [p.id, p]))
  v.index = new Map(v.items.map((p) => [p.id, p]))
  v.blocks = new Map(v.buildings.map((b) => [b.id, b]))
  v.current = v.items.filter((p) => !p.retired)
  v.from = new Map()
  v.to = new Map()
  for (const c of v.changes) {
    for (const id of c.inputs) v.to.set(id, c)
    for (const id of c.outputs) v.from.set(id, c)
  }
  return v
}
function DialogContent({ ctx }) {
  const { name, item: p } = ctx.modal
  switch (name) {
    case 'Property details':
      return <Detail ctx={ctx} p={p} />
    case 'Building details':
      return <BuildingDetail ctx={ctx} p={p} />
    case 'New building':
    case 'Edit building':
      return <BuildingForm ctx={ctx} p={p} />
    case 'New property':
    case 'New unit':
    case 'Edit property':
      return <PropertyForm ctx={ctx} p={p} />
    case 'Update occupancy':
      return <Occupancy ctx={ctx} p={p} />
    case 'Issue charge':
      return <Charge ctx={ctx} p={p} />
    case 'Subdivide property':
    case 'Merge properties':
      return <Restructure ctx={ctx} p={p} split={name === 'Subdivide property'} />
    case 'Excel import':
      return <ImportForm ctx={ctx} />
  }
}
function Pager({ rows, page, set, size = 12 }) {
  return (
    <div className="rg-page">
      <small>
        {rows.length ? 1 + page * size : 0}–{Math.min((page + 1) * size, rows.length)} of {rows.length}
      </small>
      {rows.length > size && (
        <div className="row">
          <button
            className="ico outline"
            aria-label="Previous page"
            disabled={page === 0}
            onClick={() => set(page - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {page + 1} / {Math.ceil(rows.length / size)}
          </span>
          <button
            className="ico outline"
            aria-label="Next page"
            disabled={(page + 1) * size >= rows.length}
            onClick={() => set(page + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  )
}
function History({ ctx }) {
  const { index, changes } = ctx.v
  const links = (ids) =>
    ids.map((id) => (
      <button key={id} className="rg-chip" onClick={() => ctx.detail(id)}>
        {index.get(id)?.unit || index.get(id)?.location.Property || 'Property'}
        <ChevronRight size={14} />
      </button>
    ))
  return (
    <Panel title="Subdivision & amalgamation">
      {changes.length ? (
        changes.map((c) => {
          const Icon = c.event === 'Subdivision' ? GitFork : GitMerge
          return (
            <article className="rg-event" key={c.id}>
              <div className="rg-label">
                <span className="rg-symbol">
                  <Icon size={18} />
                </span>
                <div>
                  <b>{c.event}</b>
                  <small>
                    {c.reason} · {shortDate(c.recorded_at)}
                  </small>
                </div>
              </div>
              <div className="rg-path">
                <div>
                  <small>Previous holdings</small>
                  {links(c.inputs)}
                </div>
                <ChevronRight size={17} />
                <div>
                  <small>Resulting holdings</small>
                  {links(c.outputs)}
                </div>
              </div>
            </article>
          )
        })
      ) : (
        <Empty>No subdivisions or amalgamations yet.</Empty>
      )}
    </Panel>
  )
}
function Buildings({ ctx }) {
  const { buildings, current, rights } = ctx.v
  return (
    <Panel
      title={'Buildings · ' + buildings.length}
      action={
        rights.building && (
          <button className="btn small" onClick={() => ctx.open('New building')}>
            <Plus size={15} />
            New building
          </button>
        )
      }
    >
      {buildings.length ? (
        <Table headers={['Building', 'Address', 'Units', 'Occupied', 'Actions']}>
          {buildings.map((b) => {
            const units = current.filter((p) => p.building === b.id)
            return (
              <tr key={b.id}>
                <td>
                  <button className="rg-label" onClick={() => ctx.open('Building details', b)}>
                    <span className="rg-symbol">
                      <Building2 size={18} />
                    </span>
                    <span>
                      <b>{b.name}</b>
                      <small>{b.reference}</small>
                    </span>
                  </button>
                </td>
                <td>{b.address}</td>
                <td>{units.length}</td>
                <td>{units.filter((p) => p.occupied > 0).length}</td>
                <td>
                  <button className="bare" onClick={() => ctx.open('Building details', b)}>
                    View units <ChevronRight size={16} />
                  </button>
                </td>
              </tr>
            )
          })}
        </Table>
      ) : (
        <Empty>Add the first building before registering individual units.</Empty>
      )}
    </Panel>
  )
}
function RegisterTable({ ctx, rows }) {
  const { rights: r, people } = ctx.v
  if (!rows.length) return <Empty>No properties match this view.</Empty>
  return (
    <Table
      headers={[
        'Property',
        'Class / size',
        ...(r.owners ? ['Primary owner'] : []),
        'Status',
        ...(r.billing ? ['Outstanding'] : []),
        '',
      ]}
    >
      {rows.map((p) => {
        const owner = people.get(p.holder)
        const Icon = p.building
          ? Building2
          : p.kind === 'Plot'
            ? LandPlot
            : p.type === 'Commercial'
              ? Store
              : House
        return (
          <tr key={p.id}>
            <td>
              <button className="rg-label" onClick={() => ctx.detail(p.id)}>
                <span
                  className={'rg-symbol ' + (p.building ? 'building' : p.kind === 'Plot' ? 'plot' : '')}
                >
                  <Icon size={18} />
                </span>
                <span>
                  <b>{p.unit || p.location.Property}</b>
                  <small>
                    {[
                      p.building && ctx.v.blocks.get(p.building)?.name,
                      ...ctx.v.rules.levels
                        .slice(0, -1)
                        .map((l) => p.location[l] && l + ' ' + p.location[l]),
                    ]
                      .filter(Boolean)
                      .join(' · ') || p.reference}
                  </small>
                </span>
              </button>
            </td>
            <td>
              <span>{p.kind}</span>
              <small>{p.size || 'Unrecorded'}</small>
            </td>
            {r.owners && (
              <td>
                {owner?.name || '—'}
                <small>{owner?.login}</small>
              </td>
            )}
            <td>
              <State p={p} />
            </td>
            {r.billing && (
              <td className="rg-finance">{p.balance ? amount(p.balance) : <span>Cleared</span>}</td>
            )}
            <td>
              <button className="bare" onClick={() => ctx.detail(p.id)}>
                View <ChevronRight size={15} />
              </button>
            </td>
          </tr>
        )
      })}
    </Table>
  )
}
function Directory({ ctx }) {
  const { v } = ctx
  const [tab, setTab] = useState('Properties'),
    [q, find] = useState(''),
    [page, set] = useState(0),
    [filters, apply] = useState({}),
    [more, show] = useState(false),
    [sorting, sort] = useState('Recent'),
    [downloading, download] = useState(false)
  const current = v.current,
    r = v.rights
  const summary = [
    ['Registered properties', LandPlot, () => true],
    ['Independent units', Layers3, (p) => p.building],
    ['Occupied', House, (p) => p.occupied > 0],
    ...(r.map
      ? [['Mapped properties', MapPinned, (p) => p.shape]]
      : [['Commercial', Store, (p) => p.type === 'Commercial']]),
  ]
  const detail = tab === 'Properties' || tab === 'Retired'
  const terms = q.trim().toLowerCase().split(/\s+/)
  const records = tab === 'Retired' ? v.items.filter((p) => p.retired) : current
  const matches = records.filter((p) => {
    if (filters.summary && !summary[filters.summary][2](p)) return false
    if (
      Object.entries(filters).some(
        ([k, value]) =>
          k !== 'summary' && value && value !== (k.startsWith('at:') ? p.location[k.slice(3)] : p[k]),
      )
    )
      return false
    const owner = v.people.get(p.holder)
    const string = [p.address, p.reference, owner?.name, owner?.login, p.type, p.kind, p.size]
      .join(' ')
      .toLowerCase()
    return terms.every((t) => string.includes(t))
  })
  if (sorting === 'Address')
    matches.sort((a, b) => a.address.localeCompare(b.address, 'en', { numeric: true }))
  if (sorting === 'Outstanding') matches.sort((a, b) => b.balance - a.balance)
  const index = Math.min(page, Math.max(0, Math.ceil(matches.length / 12) - 1))
  function switchTo(tab) {
    setTab(tab)
    find('')
    apply({})
    set(0)
    show(false)
  }
  function choose(k, value) {
    apply({ ...filters, [k]: value })
    set(0)
  }
  function select(label, key, items) {
    return (
      <label className="field" key={key}>
        {label}
        <select value={filters[key] || ''} onChange={(e) => choose(key, e.target.value)}>
          <option value="">All</option>
          {[...new Set(items.filter(Boolean))]
            .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
            .map((k) => (
              <option key={k}>{k}</option>
            ))}
        </select>
      </label>
    )
  }
  const num = Object.entries(filters).filter(([k, x]) => k !== 'summary' && x).length
  return (
    <div className="rg">
      <div className="rg-title">
        <div>
          <h1>Property registry</h1>
          <small>
            {ctx.name} · {v.rules.levels.join(' / ')}
          </small>
        </div>
        <div className="row wrap">
          {r.create && (
            <button className="btn" onClick={() => ctx.open('Excel import')}>
              <FileUp size={16} />
              Import Excel
            </button>
          )}
          {r.building && (
            <button className="btn" onClick={() => ctx.open('New building')}>
              <Building2 size={16} />
              New building
            </button>
          )}
          {r.create && (
            <button className="btn dark" onClick={() => ctx.open('New property')}>
              <Plus size={16} />
              New property
            </button>
          )}
        </div>
      </div>
      <div className="rg-totals">
        {summary.map(([label, Icon, test], i) => (
          <button
            key={label}
            aria-pressed={tab === 'Properties' && (filters.summary || 0) === i}
            onClick={() => {
              switchTo('Properties')
              apply({ summary: i })
            }}
          >
            <span className="rg-symbol">
              <Icon size={19} />
            </span>
            <span>
              <small>{label}</small>
              <strong>{current.filter(test).length}</strong>
            </span>
          </button>
        ))}
      </div>
      <div className="rg-tabs">
        {['Properties', 'Buildings', 'History', 'Retired'].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => switchTo(t)}>
            {t}
          </button>
        ))}
      </div>
      {detail ? (
        <Panel className="rg-table">
          <Toolbar
            query={q}
            setQuery={(x) => {
              find(x)
              set(0)
            }}
            placeholder={r.owners ? 'Search address, reference or owner' : 'Search address or reference'}
          >
            <button className="btn" aria-expanded={more} onClick={() => show(!more)}>
              <SlidersHorizontal size={16} />
              Filters {num || ''}
            </button>
            <select
              className="rg-sort"
              aria-label="Sort by"
              value={sorting}
              onChange={(e) => {
                sort(e.target.value)
                set(0)
              }}
            >
              <option value="Recent">Newest first</option>
              <option value="Address">Address A–Z</option>
              {r.billing && <option value="Outstanding">Highest dues</option>}
            </select>
            {r.export && (
              <button
                className="ico outline"
                title="Export results"
                aria-label="Export results"
                disabled={!matches.length || downloading}
                onClick={async () => {
                  download(true)
                  try {
                    await extract(ctx, matches)
                  } catch (e) {
                    ctx.fail('Could not export results. ' + e.message)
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
              {select(
                'Class',
                'kind',
                records.map((p) => p.kind),
              )}
              {select(
                'Category',
                'type',
                records.map((p) => p.type),
              )}
              {select(
                'Status',
                'status',
                records.map((p) => p.status),
              )}
              {v.rules.levels.slice(0, -1).map((l) =>
                select(
                  l,
                  'at:' + l,
                  records.map((p) => p.location[l]),
                ),
              )}
            </div>
          )}
          {(!!filters.summary || !!num || !!q) && (
            <div className="rg-applied">
              {matches.length} {matches.length === 1 ? 'match' : 'matches'}
              {filters.summary ? ' · ' + summary[filters.summary][0] : ''}
              <button className="bare" onClick={() => switchTo(tab)}>
                Clear <X size={13} />
              </button>
            </div>
          )}
          <RegisterTable ctx={ctx} rows={matches.slice(index * 12, index * 12 + 12)} />
          <Pager rows={matches} page={index} set={set} />
        </Panel>
      ) : tab === 'Buildings' ? (
        <Buildings ctx={ctx} />
      ) : (
        <History ctx={ctx} />
      )}
    </div>
  )
}

export function Registry({ ctx: parent }) {
  const { society, actor } = parent.data
  const staff = !actor.super && !!actor.kind
  const slug = society.slug
  const path = '/api/v1/registry/' + slug + '/' + (staff ? 'staff' : 'office')
  const [v, set] = useState(null),
    [modal, dialog] = useState(null),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [notice, toast] = useState('')
  const api = (b) => request(path, b)
  function open(name, item) {
    fail('')
    dialog({ name, item })
  }
  function close() {
    if (busy) return
    fail('')
    dialog(null)
    if (location.hash.startsWith('#registry/'))
      history.replaceState(null, '', location.pathname + '#registry')
  }
  useEffect(() => {
    const ctrl = new AbortController()
    request(path, null, ctrl.signal)
      .then((d) => {
        if (ctrl.signal.aborted) return
        const next = prepare(d)
        set(next)
        if (parent.filter && next.index.has(parent.filter))
          open('Property details', next.index.get(parent.filter))
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(e.message)
      })
    return () => ctrl.abort()
  }, [path, parent.filter])
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => toast(''), 3400)
    return () => clearTimeout(t)
  }, [notice])
  async function save(b) {
    if (busy) return
    wait(true)
    fail('')
    let committed = false
    try {
      const res = await api({ ...b, version: v.version })
      committed = true
      const next = prepare(await api())
      set(next)
      dialog(null)
      toast(
        res.count
          ? res.count + ' properties registered'
          : b.op === 'charge'
            ? 'Charge issued'
            : 'Registry updated',
      )
      if (res.id) open('Property details', next.index.get(res.id))
      if (res.building) open('Building details', next.blocks.get(res.building))
    } catch (e) {
      if (committed) dialog(null)
      fail(committed ? 'Saved. Reload to see the updated register.' : e.message)
    } finally {
      wait(false)
    }
  }
  if (!v) return <p>{error || 'Opening property registry…'}</p>
  const ctx = {
    v,
    modal,
    slug,
    name: society.profile.name,
    api,
    busy,
    fail,
    open,
    save,
    form: { busy, cancel: close },
    detail: (id) => open('Property details', v.index.get(id)),
    item: (id, signal) => request(path + '?item=' + id, null, signal),
    account: (id) =>
      '/' +
      slug +
      '/' +
      (staff ? 'staff?open=' + encodeURIComponent('properties/' + id) : 'accounts') +
      '#properties/' +
      id,
  }
  return (
    <>
      {error && !modal && (
        <div className="error" role="alert">
          {error}{' '}
          <button className="bare" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      )}
      <Directory ctx={ctx} />
      {modal && (
        <Drawer
          title={modal.name}
          close={close}
          problem={error}
          busy={busy}
          key={modal.name + (modal.item?.id || '')}
        >
          <datalist id="rg-sizes">
            {v.rules.sizes.map((x) => (
              <option value={x} key={x} />
            ))}
          </datalist>
          <DialogContent ctx={ctx} />
        </Drawer>
      )}
      {notice && !modal && (
        <div className="toast row" role="status">
          <Check size={16} />
          {notice}
        </div>
      )}
    </>
  )
}

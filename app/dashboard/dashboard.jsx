'use client'
import { useEffect, useState } from 'react'
import {
  SlidersHorizontal,
  CalendarDays,
  TriangleAlert,
  MapPin,
  ChevronRight,
  RotateCw,
  ChevronLeft,
} from 'lucide-react'
import { Drawer, Toolbar, Empty } from '../kit'
import { monthStart, previous, shift, dayLabel } from '../../lib/dashboard/options.mjs'
import { Widget, MetricList } from './widgets'
import { Editor, Results } from './forms'

async function api(path, params = {}, body, signal) {
  const r = await fetch(path + '?' + new URLSearchParams(params), {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (r.status === 401) {
    location.reload()
    throw Error('Sign in again.')
  }
  const data = await r.json().catch(() => null)
  if (!r.ok || !data) throw Error(data?.error || 'Dashboard unavailable. Try again.')
  return data
}
function Details({ ctx, modal }) {
  const [search, find] = useState(''),
    [index, page] = useState(0),
    [result, set] = useState(null),
    [error, problem] = useState('')
  const [group, pick] = useState('Location'),
    [level, setLevel] = useState(ctx.view.levels.includes('Block') ? 'Block' : ctx.view.levels[0])
  const metric = modal.item.key
  useEffect(() => {
    const controller = new AbortController()
    set(null)
    problem('')
    const timer = setTimeout(
      () =>
        api(ctx.path, { ...ctx.params, metric, search, page: index, group, level }, null, controller.signal)
          .then(set)
          .catch((e) => {
            if (!controller.signal.aborted) problem(e.message)
          }),
      search ? 250 : 0,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [ctx.path, ctx.params, index, search, group, level, metric])
  return (
    <>
      {metric === 'duesGroups' && (
        <div className="row wrap pad">
          <select
            aria-label="Break down outstanding dues"
            value={group}
            onChange={(e) => {
              pick(e.target.value)
              find('')
              page(0)
            }}
          >
            {ctx.view.breakdowns.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          {group === 'Location' && (
            <select
              aria-label="Location level"
              value={level}
              onChange={(e) => {
                setLevel(e.target.value)
                page(0)
              }}
            >
              {ctx.view.levels.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          )}
        </div>
      )}
      <Toolbar
        query={search}
        setQuery={(v) => {
          find(v)
          page(0)
        }}
        placeholder="Search matching records"
      />
      {error ? (
        <div className="error">{error}</div>
      ) : result ? (
        <>
          <div className="dash-caption">
            {result.total} matching {result.total === 1 ? 'record' : 'records'}{' '}
            {ctx.params.block && ' · Block ' + ctx.params.block}{' '}
            {['finance', 'billing', 'activity', 'collections'].includes(result.section) &&
              ' · ' + ctx.view.from + ' to ' + ctx.view.to}
          </div>
          <Results items={result.items} ctx={ctx} />
          {result.total > 40 && (
            <div className="between pad">
              <button className="btn" disabled={!index} onClick={() => page(index - 1)}>
                Previous
              </button>
              <span>Page {index + 1}</span>
              <button
                className="btn"
                disabled={(index + 1) * 40 >= result.total}
                onClick={() => page(index + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="pad">Loading records…</p>
      )}
    </>
  )
}
export function Dashboard({ ctx: parent }) {
  const { society, actor } = parent.data
  const staff = !actor.super && !!actor.kind
  const path = '/api/v1/dashboard/' + society.slug + '/' + (staff ? 'staff' : 'office')
  const [params, change] = useState({}),
    [view, set] = useState(null),
    [rev, reload] = useState(0),
    [stack, draw] = useState([]),
    [busy, wait] = useState(false),
    [loading, load] = useState(false),
    [error, problem] = useState(''),
    [notice, toast] = useState('')
  const modal = stack.at(-1)
  useEffect(() => {
    const controller = new AbortController()
    load(true)
    problem('')
    api(path, params, null, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) set(data)
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          set(null)
          problem(e.message)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) load(false)
      })
    return () => controller.abort()
  }, [path, params, rev])
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]'))
        reload((v) => v + 1)
    }
    const timer = setInterval(refresh, 120000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => toast(''), 3500)
      return () => clearTimeout(t)
    }
  }, [notice])
  const close = () => {
    draw([])
    problem('')
  }
  const open = (type, title, item) => {
    problem('')
    draw((prev) => [...prev, { type, title, item }])
  }
  const drill = (m) => open('details', m.key === 'duesGroups' ? 'Outstanding dues' : m.label, m)
  const filter = (next) => change((current) => ({ ...current, ...next }))
  const href = (key) =>
    key.startsWith('membership/') ||
    key.startsWith('bookings/') ||
    /^(possession|transfers|certificates)\//.test(key)
      ? '#' + key
      : '/' +
        society.slug +
        '/' +
        (staff ? 'staff?open=' + encodeURIComponent(key) : 'accounts') +
        '#' +
        key
  const save = async (body) => {
    if (busy) return
    wait(true)
    problem('')
    try {
      await api(path, {}, { version: view.version, ...body })
      close()
      reload((v) => v + 1)
      toast('Changes saved')
    } catch (e) {
      problem(e.message)
    } finally {
      wait(false)
    }
  }
  const ctx = { view, href, close, open, drill, busy, filter, save, path, params }
  const setPeriod = (value) => {
    if (value === 'Custom dates') return open('dates', 'Financial reporting dates')
    let to = view.day,
      from = monthStart(to)
    if (value === 'Last month') {
      to = previous(to)
      from = monthStart(to)
    }
    if (value === 'Last 90 days') from = shift(to, -89)
    if (value === 'Year to date') from = to.slice(0, 4) + '-01'
    filter({ range: value, to, from })
  }
  if (!view)
    return (
      <div className="dash-loading" role="status">
        {error || 'Loading dashboard…'}
        {error && (
          <button
            className="btn"
            onClick={() => {
              change({})
              reload((r) => r + 1)
            }}
          >
            Refresh
          </button>
        )}
      </div>
    )
  const visible = view.layout.order.filter((k) => !view.layout.hidden.includes(k))
  return (
    <div className="dash">
      <div className="between title">
        <div>
          <h1>{staff ? 'Work dashboard' : 'Society overview'}</h1>
          <small>
            {society.profile.name}
            {view.sample ? ' · Sample records included' : ''} · {dayLabel(view.from)} – {dayLabel(view.to)}{' '}
            {view.to.slice(0, 4)}
          </small>
        </div>
        <div className="actions">
          {view.blocks.length > 0 && (
            <label className="dash-pick">
              <MapPin size={16} />
              <select
                aria-label="Filter by block"
                value={params.block || ''}
                onChange={(e) => filter({ block: e.target.value })}
              >
                <option value="">All blocks</option>
                {view.blocks.map((k) => (
                  <option key={k} value={k}>
                    Block {k}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(view.sections.billing || view.sections.collections || view.sections.finance) && (
            <label className="dash-pick">
              <CalendarDays size={16} />
              <select
                aria-label="Reporting period"
                value={params.range || 'This month'}
                onChange={(e) => setPeriod(e.target.value)}
              >
                {['This month', 'Last month', 'Last 90 days', 'Year to date', 'Custom dates'].map((k) => (
                  <option key={k} value={k}>
                    {k === 'Custom dates' && params.range === k
                      ? dayLabel(view.from) + ' – ' + dayLabel(view.to)
                      : k}
                  </option>
                ))}
              </select>
            </label>
          )}
          {params.range === 'Custom dates' && (
            <button className="bare" onClick={() => setPeriod('Custom dates')}>
              Edit dates
            </button>
          )}
          <button className="btn" onClick={() => open('layout', 'Customize dashboard')}>
            <SlidersHorizontal size={16} />
            Customize
          </button>
          <button
            className="ico"
            disabled={loading}
            aria-label="Refresh dashboard"
            onClick={() => reload((r) => r + 1)}
          >
            <RotateCw size={17} />
          </button>
        </div>
      </div>
      {params.block && (
        <p className="dash-hint">
          Block {params.block} applies to property, collection and case records. Infrastructure, accounts
          and financial statements cover the whole society.
        </p>
      )}
      {view.critical.map((r) => (
        <div key={r.id} role="alert" className="dash-critical">
          <TriangleAlert size={20} />
          <strong>{r.title}</strong>
          <span>{r.sub}</span>
          {r.link ? (
            <a className="bare" href={href(r.link)}>
              View incident <ChevronRight size={15} />
            </a>
          ) : (
            <button className="bare" onClick={() => drill(view.sections.alerts[0])}>
              View alert
            </button>
          )}
        </div>
      ))}
      <div className="dash-grid" aria-busy={loading}>
        {visible.map((id, i) => {
          const full = ['totals', 'overdue', 'mine'].includes(id)
          const nextFull = !visible[i + 1] || ['totals', 'overdue', 'mine'].includes(visible[i + 1])
          let prior = 0
          for (let j = i - 1; j >= 0 && !['totals', 'overdue', 'mine'].includes(visible[j]); j--) prior++
          return (
            <div
              key={id}
              className={
                'dash-cell ' + (full || (nextFull && prior % 2 === 0) ? 'wide' : '') + ' widget-' + id
              }
            >
              <Widget id={id} ctx={ctx} />
            </div>
          )
        })}
      </div>
      {!visible.length && (
        <div className="panel">
          <Empty>Your dashboard is empty.</Empty>
          <button className="bare dash-more" onClick={() => open('layout', 'Customize dashboard')}>
            Restore widgets
          </button>
        </div>
      )}
      {modal && (
        <Drawer
          key={modal.type + stack.length}
          title={modal.title}
          busy={busy}
          problem={error}
          close={close}
        >
          {stack.length > 1 && (
            <button
              className="bare dash-back"
              disabled={busy}
              onClick={() => {
                problem('')
                draw(stack.slice(0, -1))
              }}
            >
              <ChevronLeft size={16} />
              Back
            </button>
          )}
          {modal.type === 'details' ? (
            <Details ctx={ctx} modal={modal} />
          ) : modal.type === 'group' ? (
            <Results items={modal.item.children} ctx={ctx} />
          ) : modal.type === 'category' ? (
            <MetricList ctx={ctx} items={modal.item} />
          ) : (
            <Editor ctx={ctx} modal={modal} />
          )}
        </Drawer>
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </div>
  )
}

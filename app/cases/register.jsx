'use client'
import { Contacts } from '../community/contacts'
import { Directory } from '../community/directory'
import { useState, useEffect, useCallback } from 'react'
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  Download,
  FileText,
  FileX2,
  Plus,
  Settings2,
} from 'lucide-react'
import { date, stamp, Drawer, Empty, Panel, Table, Toolbar } from '../kit'
import { Pager, pageSize, workbook } from '../bookings/common'
import { Uploads, Note } from './shared'
import * as possession from '../possession/forms'
import * as transfers from '../transfers/forms'
import * as certificates from '../certificates/forms'

import * as community from '../community/forms'
import { communityPaths, modules as names } from '../../lib/catalog.mjs'
import { HardHat, House, KeyRound, Car, Contact, DoorOpen, ShieldAlert, Phone } from 'lucide-react'
const modules = {
  ...Object.fromEntries(
    Object.entries(communityPaths).map(([code, path]) => [
      path,
      {
        ...community,
        title: names[code],
        done: { 12: 'Completed', 15: 'Active', 16: 'Active', 17: 'Inside', 18: 'Resolved' }[code],
      },
    ]),
  ),
  possession: { ...possession, title: 'Possession', done: 'Handed over' },
  transfers: { ...transfers, title: 'Transfers & inheritance', done: 'Completed' },
  certificates: { ...certificates, title: 'Certificates', done: 'Valid' },
}
const labels = {
  construction: ['Project', 'New project'],
  vehicles: ['Vehicle', 'Register vehicle'],
  workers: ['Worker', 'Register worker'],
  visitors: ['Visit', 'Invite visitor'],
  incidents: ['Incident', 'Report incident'],
}
const state = (c, v) =>
  c.revoked_at
    ? 'Revoked'
    : !['Inside', 'Departed'].includes(c.status) && c.issued && c.expires && c.expires < v.day
      ? 'Expired'
      : c.status === 'Issued'
        ? 'Valid'
        : c.status
const tone = (c, v) =>
  ['Revoked', 'Expired', 'Rejected'].includes(state(c, v)) ? 'orange' : c.issued ? 'green' : 'sand'
function Badge({ item, v }) {
  return <span className={'rg-state ' + tone(item, v)}>{state(item, v)}</span>
}
function DetailPanel({ ctx, item, mod, path }) {
  const { v } = ctx
  const [docs, setDocs] = useState([])
  return (
    <div className="case-stack pad cs-detail">
      <div className="between wrap">
        <h2>{item.reference}</h2>
        <Badge item={item} v={v} />
      </div>
      <div>
        <b>{item.title.split(' · ')[0]}</b>
        <small>
          {item.applicantName} · {date(item.created_at)}
        </small>
        <small>{item.asset}</small>
      </div>
      {item.letter && (
        <div className="case-pair">
          <a className="btn dark" download href={path + '?pdf=' + item.id}>
            <Download size={16} />
            Download PDF
          </a>
          {item.verification && (
            <a className="btn" target="_blank" rel="noopener noreferrer" href={item.verification}>
              Verify online
              <ArrowUpRight size={16} />
            </a>
          )}
        </div>
      )}
      {item.review && (
        <Note>
          Approval {item.review.position} of {item.review.total} · {item.review.step}
        </Note>
      )}
      {item.documents.length > 0 && (
        <div className="case-box">
          <b>Documents</b>
          {item.documents.map((d) => (
            <a key={d.id} href={path + '?item=' + item.id + '&document=' + d.id} download className="between">
              <span>
                {d.label}
                <small>{d.name}</small>
              </span>
              <Download size={16} />
            </a>
          ))}
        </div>
      )}
      {!item.closed_at && (v.rights.edit || v.resident) && (
        <details>
          <summary>Add documents</summary>
          <div className="case-stack">
            <Uploads
              labels={v.code === '16' ? ['Police verification'] : item.data.rules?.documents || []}
              value={docs}
              onChange={setDocs}
            />
            <button
              className="btn"
              disabled={!docs.length || ctx.busy}
              onClick={() => ctx.save({ op: 'attach', id: item.id, documents: docs })}
            >
              Save documents
            </button>
          </div>
        </details>
      )}
      <mod.Detail ctx={ctx} item={item} />
      <div className="case-stack cs-history">
        <h3>Application history</h3>
        {[...item.history].reverse().map((h, i) => (
          <div key={i}>
            <b>{h.event}</b>
            <small>{[stamp(h.at), h.actor].filter(Boolean).join(' · ')}</small>
          </div>
        ))}
      </div>
    </div>
  )
}
function Register({ ctx: parent, kind }) {
  const [noun, createLabel] = labels[kind] || ['Application', 'New application']
  const all = 'All ' + noun.toLowerCase() + 's'
  const mod = modules[kind],
    { actor, society } = parent.data
  const surface =
    actor.super || !actor.kind
      ? 'office'
      : ['owner', 'family', 'renter'].includes(actor.kind)
        ? 'resident'
        : 'staff'
  const filter = parent.filter || '',
    slug = society.slug
  const path = '/api/v1/' + kind + '/' + slug + '/' + surface
  const [v, set] = useState(null),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [modal, show] = useState(''),
    [notice, toast] = useState('')
  const [q, search] = useState(''),
    [page, go] = useState(0),
    [tab, pick] = useState(filter === 'pending' ? 'Open' : all),
    [status, choose] = useState('')
  const api = useCallback(
    async (body, signal) => {
      const res = await fetch(path, {
        method: body ? 'POST' : 'GET',
        cache: 'no-store',
        signal,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) throw Error(data?.error || 'Unable to load applications. Please refresh.')
      return data
    },
    [path],
  )
  useEffect(() => {
    const controller = new AbortController()
    api(null, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        set(data)
        if (/^(new|file)(\/|$)/.test(filter) && data.rights.create) show('new')
        else if (data.items?.some((i) => i.id === filter)) show(filter)
        else if (filter === 'settings' && data.rights.configure) show('settings')
        else if (filter && filter !== 'pending') fail('This application is unavailable.')
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message)
      })
    return () => controller.abort()
  }, [api, filter])
  function open(id) {
    toast('')
    fail('')
    show(id)
  }
  function close() {
    if (busy) return
    show('')
    fail('')
    if (filter && filter !== 'pending' && location.hash === '#' + kind + '/' + filter)
      history.replaceState(null, '', location.pathname + location.search + '#' + kind)
  }
  async function save(body) {
    if (busy) return
    wait(true)
    fail('')
    toast('')
    let saved = false
    try {
      const result = await api({ ...body, version: v.version })
      saved = true
      const next = await api()
      set(next)
      parent.refresh?.()
      const id = result.id || body.id
      show(next.items?.some((i) => i.id === id) ? id : '')
      toast(
        result.intermediate
          ? 'Review recorded. The next approval is pending.'
          : body.op === 'apply'
            ? noun + ' submitted'
            : body.op === 'attach'
              ? 'Documents saved'
              : 'Changes saved',
      )
    } catch (e) {
      if (saved) show('')
      fail(saved ? 'Saved. Refresh to load the current records.' : e.message)
    } finally {
      wait(false)
    }
  }
  if (!v) return error ? <div className="error">{error}</div> : <p role="status">Loading applications…</p>
  const ctx = { v, busy, save, close, fail, filter, slug }
  if (v.code === '19') return <Contacts ctx={ctx} key={v.version} error={error} notice={notice} />
  if (v.rows) return <Directory ctx={ctx} error={error} notice={notice} />
  const assets = new Map(
    [...v.properties, ...v.files].map((p) => [p.id, [p.reference, p.address].filter(Boolean).join(' · ')]),
  )
  const rows = v.items.map((c) => ({
    ...c,
    asset: assets.get(c.property || c.file_id) || c.data.before?.address || c.title,
  }))
  const cards = [
    [all, ClipboardList, () => true],
    ['Open', Clock3, (c) => !c.closed_at],
    [mod.done, CheckCircle2, (c) => state(c, v) === mod.done],
    [
      ['certificates', 'vehicles', 'workers', 'visitors'].includes(kind) ? 'Inactive' : 'Rejected',
      FileX2,
      (c) => ['Expired', 'Rejected', 'Revoked'].includes(state(c, v)),
    ],
  ]
  const filtered = rows
    .filter(cards.find((c) => c[0] === tab)[2])
    .filter(
      (c) =>
        (!status || status === state(c, v)) &&
        [
          c.asset,
          c.applicantName,
          c.title,
          c.reference,
          state(c, v),
          c.data.transferRef,
          c.data.badge,
          c.data.bay,
          c.data.vehicle,
          c.data.role,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
  const at = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1))
  const item = rows.find((i) => i.id === modal)
  const isNew = modal === 'new',
    settings = modal === 'settings'
  const dialogTitle = isNew ? createLabel : settings ? 'Settings' : noun + ' details'
  return (
    <div className="rg cs">
      <div className="rg-title">
        <div>
          <h1>{mod.title}</h1>
          <small>
            {v.profile.name} · {v.resident ? 'My ' + noun.toLowerCase() + 's' : noun + ' register'}
          </small>
        </div>
        <div className="row wrap">
          {v.rights.configure && (
            <button className="btn" onClick={() => open('settings')}>
              <Settings2 size={16} />
              Settings
            </button>
          )}
          {v.rights.create && (
            <button className="btn dark" onClick={() => open('new')}>
              <Plus size={16} />
              {createLabel}
            </button>
          )}
        </div>
      </div>
      {!modal && error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      {!modal && notice && <Note>{notice}</Note>}
      <div className="rg-totals">
        {cards.map(([label, Icon, match]) => (
          <button
            key={label}
            aria-pressed={tab === label && !status}
            onClick={() => {
              pick(label)
              choose('')
              go(0)
              search('')
            }}
          >
            <span className="rg-symbol">
              <Icon size={20} />
            </span>
            <span>
              <small>{label}</small>
              <strong>{rows.filter(match).length}</strong>
            </span>
          </button>
        ))}
      </div>
      <Panel className="rg-table">
        <Toolbar
          query={q}
          setQuery={(text) => {
            go(0)
            search(text)
          }}
          placeholder={'Search ' + noun.toLowerCase() + 's'}
        >
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => {
              go(0)
              choose(e.target.value)
              pick(all)
            }}
          >
            <option value="">All statuses</option>
            {[...new Set(rows.map((i) => state(i, v)))].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          {v.rights.export && (
            <button
              className="ico outline"
              aria-label="Export results"
              title="Export results"
              disabled={!filtered.length}
              onClick={() =>
                workbook(
                  slug + '-' + kind,
                  'Applications',
                  [
                    'Reference',
                    'Application',
                    'Property or file',
                    'Applicant',
                    'Submitted',
                    'Status',
                    'Issued',
                    'Valid through',
                  ],
                  filtered.map((c) => [
                    c.reference,
                    c.title,
                    c.asset,
                    c.applicantName,
                    date(c.created_at),
                    state(c, v),
                    c.issued || '',
                    c.expires || '',
                  ]),
                ).catch((e) => fail(e.message))
              }
            >
              <Download size={17} />
            </button>
          )}
        </Toolbar>
        {filtered.length ? (
          <Table headers={['Reference', noun, 'Applicant', 'Status', '']}>
            {filtered.slice(at * pageSize, (at + 1) * pageSize).map((c) => (
              <tr key={c.id}>
                <td>
                  <button className="rg-label" onClick={() => open(c.id)}>
                    <span className="rg-symbol">
                      <FileText size={17} />
                    </span>
                    <b>{c.reference}</b>
                  </button>
                  <small>{date(c.created_at)}</small>
                </td>
                <td>
                  <strong>{kind === 'incidents' ? c.title : c.title.split(' · ')[0]}</strong>
                  <small>{c.asset}</small>
                </td>
                <td>{c.applicantName || '—'}</td>
                <td>
                  <Badge item={c} v={v} />
                  {c.expires && <small>Until {date(c.expires)}</small>}
                </td>
                <td>
                  <button className="bare" onClick={() => open(c.id)}>
                    View
                    <ChevronRight size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>{rows.length ? 'No matching records.' : 'No ' + noun.toLowerCase() + 's yet.'}</Empty>
        )}
        <Pager size={filtered.length} page={at} set={go} />
      </Panel>
      {modal && (
        <Drawer key={modal + '-' + v.version} title={dialogTitle} busy={busy} close={close} problem={error}>
          {notice && (
            <div className="cs-note cs-banner" role="status">
              {notice}
            </div>
          )}
          {isNew ? (
            <mod.New ctx={ctx} />
          ) : settings ? (
            <mod.Settings ctx={ctx} />
          ) : (
            item && <DetailPanel item={item} mod={mod} ctx={ctx} path={path} />
          )}
        </Drawer>
      )}
    </div>
  )
}
const register =
  (kind) =>
  ({ ctx }) => <Register key={ctx.data.society.slug + '/' + (ctx.filter || '')} kind={kind} ctx={ctx} />
export const Possession = register('possession')
export const Transfers = register('transfers')
export const Certificates = register('certificates')

const icons = [HardHat, House, KeyRound, Car, Contact, DoorOpen, ShieldAlert, Phone]
export const communityNav = Object.fromEntries(
  Object.entries(communityPaths).map(([code, path], i) => [
    path,
    [
      [
        'Construction',
        'Residents',
        'Occupancy',
        'Vehicles & parking',
        'Workers',
        'Visitors & gates',
        'Security incidents',
        'Emergency contacts',
      ][i],
      icons[i],
      register(path),
      code,
    ],
  ]),
)
export const available = (society, path) =>
  !Object.hasOwn(communityNav, path) || society.modules[communityNav[path][3]] === 'Enabled'

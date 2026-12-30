'use client'
import { useCallback, useEffect, useState } from 'react'
import { Drawer, Panel, Empty, Field, Table, Tag, stamp } from '../kit'
import { workbook } from '../bookings/common'
import { Facts } from '../cases/shared'
import './reports.css'

function Record({ data }) {
  if (data == null || data === '') return <p className="quiet-empty">No extra fields on this event.</p>
  if (typeof data !== 'object') return <p>{String(data)}</p>
  if (Array.isArray(data))
    return <Facts rows={data.map((item, i) => [String(i + 1), typeof item === 'object' ? JSON.stringify(item) : String(item)])} />
  const entries = Object.entries(data)
  if (!entries.length) return <p className="quiet-empty">No extra fields on this event.</p>
  const nested = entries.filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v))
  const flat = entries.filter(([, v]) => !v || typeof v !== 'object' || Array.isArray(v))
  return (
    <>
      {flat.length ? (
        <Facts
          rows={flat.map(([k, v]) => [k, Array.isArray(v) ? v.filter(Boolean).join(', ') || '—' : String(v ?? '—')])}
        />
      ) : null}
      {nested.map(([k, v]) => (
        <div key={k} className="stack tight">
          <h3>{k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}</h3>
          <Record data={v} />
        </div>
      ))}
    </>
  )
}

function Sheet({ title, busy, close, children }) {
  return (
    <Drawer title={title} busy={busy} close={close}>
      <div className="rp-sheet">
        <div className="stack drawer-pad">{children}</div>
        <div className="foot row">
          <button type="button" className="btn" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </Drawer>
  )
}

function surfaceOf(ctx) {
  if (ctx.resident) return 'resident'
  if (ctx.data?.actor?.kind) return 'staff'
  return 'office'
}

function parseRows(kind, text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const body = lines[0] && /address|holder|name|identity|idtype/i.test(lines[0]) ? lines.slice(1) : lines
  return body.map((line) => {
      const parts = line.split(/[,\t;]/).map((p) => p.trim())
      if (kind === 'Property') return { address: parts[0], holder: parts[1] }
      return { name: parts[0], idType: parts[1] || 'CNIC', identity: parts[2] }
    })
}

function downloadPdf(name, data) {
  const a = document.createElement('a')
  a.href = 'data:application/pdf;base64,' + data
  a.download = name
  a.click()
}

function filtersOf(form) {
  const b = form ? Object.fromEntries(new FormData(form)) : {}
  return { q: b.q, from: b.from, to: b.to, status: b.status }
}

export function Reports({ ctx }) {
  const { society } = ctx.data
  const path = '/api/v1/reports/' + society.slug + '/' + surfaceOf(ctx)
  const api = useCallback(
    async (body) => {
      const r = await fetch(path, {
        method: body ? 'POST' : 'GET',
        cache: 'no-store',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await r.json().catch(() => null)
      if (!r.ok || !data) throw Error(data?.error || 'Unable to load.')
      return data
    },
    [path],
  )
  const [v, setV] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [drawer, setDrawer] = useState(null),
    [tab, setTab] = useState('reports'),
    [report, setReport] = useState(''),
    [result, setResult] = useState(null),
    [preview, setPreview] = useState(null)
  useEffect(() => {
    let live = true
    api()
      .then((data) => {
        if (!live) return
        setV(data)
        setError('')
        setReport((cur) => cur || data.catalog[0]?.id || '')
      })
      .catch((e) => live && setError(e.message))
    return () => {
      live = false
    }
  }, [api])
  async function save(payload, { stay } = {}) {
    if (!v) return
    setBusy(true)
    setError('')
    try {
      const next = await api({ version: v.version, ...payload })
      setV(next)
      if (next.rows && next.headers) setResult(next)
      if (next.batch) setPreview(next)
      if (!stay) setDrawer(null)
      return next
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (error && !v) return <Empty>{error}</Empty>
  if (!v) return <Empty>Loading…</Empty>
  const spec = v.catalog.find((r) => r.id === report) || v.catalog[0]
  async function exportReport(format) {
    if (!spec) return
    const b = result?.filters || filtersOf(document.getElementById('report-filters'))
    const next = await save({
      op: 'export',
      format,
      report: spec.id,
      q: b.q,
      from: b.from,
      to: b.to,
      status: b.status,
    })
    if (format === 'excel' && next?.rows)
      await workbook(
        society.slug + '-' + spec.id,
        spec.title,
        next.headers,
        next.rows.map((row) => row.map((value) => ({ value }))),
      )
    if (next?.data) downloadPdf(next.name, next.data)
  }
  return (
    <div className="stack">
      {error && <p className="error">{error}</p>}
      <p className="lede">
        Run filtered reports for enabled modules, export Excel or PDF, preview property and identity imports, and
        restore this society’s backup. View permission cannot export. Audit remains D18 configuration history and
        D112–D114 work-account logs.
      </p>
      <div className="rg-tabs">
        {[
          ['reports', 'Reports'],
          ['imports', 'Imports'],
          ['backups', 'Backups'],
          ['audit', 'Audit'],
        ].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'reports' && (
        <Panel title="Filtered report">
          {!v.catalog.length ? (
            <Empty>No reports are available for your modules and permissions.</Empty>
          ) : (
            <>
              <form
                id="report-filters"
                className="stack pad"
                onSubmit={async (e) => {
                  e.preventDefault()
                  const b = Object.fromEntries(new FormData(e.currentTarget))
                  await save({ op: 'run', report, q: b.q, from: b.from, to: b.to, status: b.status })
                }}
              >
                <fieldset disabled={busy} className="stack rp-fields">
                  <div className="rp-catalog">
                    {v.catalog.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        aria-pressed={spec?.id === r.id}
                        onClick={() => {
                          setReport(r.id)
                          setResult(null)
                        }}
                      >
                        <strong>{r.title}</strong>
                        <small>{r.moduleName}</small>
                      </button>
                    ))}
                  </div>
                  <Field name="q" label="Search" required={false} maxLength={80} placeholder="Name, address or reference" />
                  <div className="row wrap">
                    <Field name="from" label="From" type="date" required={false} />
                    <Field name="to" label="To" type="date" required={false} />
                    <Field name="status" label="Status" required={false} maxLength={40} placeholder="Open, Active, Verified…" />
                  </div>
                </fieldset>
                <div className="row wrap">
                  <button className="btn dark" disabled={busy}>
                    Run
                  </button>
                  {v.rights.export && (
                    <>
                      <button type="button" className="btn" disabled={busy || !spec} onClick={() => exportReport('excel')}>
                        Export Excel
                      </button>
                      <button type="button" className="btn" disabled={busy || !spec} onClick={() => exportReport('pdf')}>
                        Export PDF
                      </button>
                    </>
                  )}
                </div>
              </form>
              {result?.rows ? (
                result.rows.length ? (
                  <Table headers={[...result.headers, '']}>
                    {result.rows.map((row, i) => (
                      <tr key={i}>
                        {row.map((cell, j) => (
                          <td key={j}>{String(cell ?? '')}</td>
                        ))}
                        <td>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => setDrawer({ kind: 'row', headers: result.headers, row })}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </Table>
                ) : (
                  <Empty>No rows match these filters.</Empty>
                )
              ) : (
                <p className="quiet-empty pad">Run a report to list matching records for this society.</p>
              )}
            </>
          )}
        </Panel>
      )}
      {tab === 'imports' && (
        <Panel title="Bulk import">
          <div className="stack pad">
            <p className="lede">
              Property import registers unique addresses for an active owner login. Identity import screens CNIC, NICOP,
              passport and registration numbers against this society only and does not create memberships.
            </p>
            {v.rights.create ? (
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault()
                  const b = Object.fromEntries(new FormData(e.currentTarget))
                  await save({ op: 'preview', kind: b.kind, rows: parseRows(b.kind, b.source) })
                }}
              >
                <fieldset disabled={busy} className="stack rp-fields">
                  <label className="field">
                    Kind
                    <select name="kind" defaultValue="Property">
                      {v.options.kinds.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Rows
                    <textarea
                      name="source"
                      rows={8}
                      required
                      placeholder={'Property: Block E · Street 1 · House 9,1025\nIdentity: Hina Nadeem,Passport,DEMO07001'}
                    />
                    <small>One record per line. Header row optional. Comma, tab or semicolon separated.</small>
                  </label>
                </fieldset>
                <div className="row wrap">
                  <button className="btn dark" disabled={busy}>
                    Preview
                  </button>
                  {preview?.rows && (
                    <button
                      type="button"
                      className="btn"
                      disabled={busy || !preview.rows.some((r) => r.status === 'Ready')}
                      onClick={() =>
                        save({
                          op: 'commit',
                          kind: preview.batch.kind,
                          rows: preview.rows.map((r) => ({
                            address: r.payload.address,
                            holder: r.payload.holder,
                            name: r.payload.name,
                            idType: r.payload.idType,
                            identity: r.payload.identity,
                          })),
                        })
                      }
                    >
                      Commit ready rows
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <Empty>You need create permission to import.</Empty>
            )}
          </div>
          {preview?.rows && (
            <Table headers={['Line', 'Status', 'Message', '']}>
              {preview.rows.map((r) => (
                <tr key={r.line}>
                  <td>{r.line}</td>
                  <td>
                    <Tag>{r.status}</Tag>
                  </td>
                  <td>{r.message}</td>
                  <td>
                    <button type="button" className="btn" onClick={() => setDrawer({ kind: 'import', row: r })}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </Table>
          )}
          {v.batches.map((b) => (
            <div key={b.id} className="ap-row">
              <span className="grow">
                {b.kind}
                <small>
                  {b.status} · {stamp(b.created_at)} · {b.actor}
                </small>
              </span>
              <Tag>{b.status}</Tag>
            </div>
          ))}
        </Panel>
      )}
      {tab === 'backups' && (
        <>
          <Panel title="Schedule">
            <form
              className="stack pad"
              onSubmit={(e) => {
                e.preventDefault()
                const b = Object.fromEntries(new FormData(e.currentTarget))
                save({
                  op: 'settings',
                  frequency: b.frequency,
                  retainDays: Number(b.retainDays),
                  settingsVersion: v.settings.version,
                })
              }}
            >
              {v.rights.edit ? (
                <fieldset disabled={busy} className="stack rp-fields">
                  <label className="field">
                    Frequency
                    <select name="frequency" defaultValue={v.settings.frequency}>
                      {v.options.frequencies.map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>
                  </label>
                  <Field
                    name="retainDays"
                    label="Retain days"
                    type="number"
                    min={1}
                    max={3650}
                    defaultValue={v.settings.retainDays}
                  />
                </fieldset>
              ) : (
                <p>
                  {v.settings.frequency} · keep {v.settings.retainDays} days
                </p>
              )}
              <div className="row wrap">
                {v.rights.edit && (
                  <button className="btn dark" disabled={busy}>
                    Save schedule
                  </button>
                )}
                {v.rights.create && (
                  <button type="button" className="btn" disabled={busy} onClick={() => save({ op: 'backup' })}>
                    Back up now
                  </button>
                )}
              </div>
            </form>
          </Panel>
          <Panel title="Snapshots">
            {v.backups.length ? (
              v.backups.map((b) => (
                <div key={b.id} className="ap-row">
                  <span className="grow">
                    {b.kind}
                    <small>
                      {stamp(b.created_at)} · {b.actor} · {b.payload_society}
                    </small>
                  </span>
                  <button type="button" className="btn" onClick={() => setDrawer({ kind: 'backup', row: b })}>
                    View
                  </button>
                  {v.rights.approve && (
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => {
                        if (confirm('Restore this snapshot into the current society without sending inbox notices?'))
                          save({ op: 'restore', id: b.id })
                      }}
                    >
                      Restore
                    </button>
                  )}
                </div>
              ))
            ) : (
              <Empty>No backups yet.</Empty>
            )}
          </Panel>
        </>
      )}
      {tab === 'audit' && (
        <>
          <Panel title="Platform configuration (D18)">
            {v.platform.length ? (
              v.platform.map((h, i) => (
                <div key={i} className="ap-row">
                  <span className="grow">
                    {h.description}
                    <small>
                      {stamp(h.occurred_at)} · {h.username} · {h.society || 'platform'}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setDrawer({ kind: 'audit', title: h.description, details: h.details || {} })}
                  >
                    View
                  </button>
                </div>
              ))
            ) : (
              <Empty>Platform configuration history is available to the platform super admin.</Empty>
            )}
          </Panel>
          <Panel title="Work account log (D112–D114)">
            {v.workAudit.length ? (
              v.workAudit.map((h, i) => (
                <div key={i} className="ap-row">
                  <span className="grow">
                    {h.event}
                    <small>
                      {stamp(h.at)} · {h.actor} · {h.login}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      setDrawer({
                        kind: 'audit',
                        title: h.event,
                        details: { actor: h.actor, login: h.login, at: stamp(h.at) },
                      })
                    }
                  >
                    View
                  </button>
                </div>
              ))
            ) : (
              <Empty>Account log requires Review account log. Transfer, payment and maintenance histories stay on their modules.</Empty>
            )}
          </Panel>
        </>
      )}
      {drawer?.kind === 'row' && (
        <Sheet title="Report row" busy={busy} close={() => setDrawer(null)}>
          <div className="meta">
            <strong>{String(drawer.row[0] ?? 'Record')}</strong>
            {drawer.headers[1] ? <small>{drawer.headers[1]} · {String(drawer.row[1] ?? '—')}</small> : null}
          </div>
          <Facts rows={drawer.headers.map((h, i) => [h, String(drawer.row[i] ?? '—')])} />
        </Sheet>
      )}
      {drawer?.kind === 'import' && (
        <Sheet title={'Import line ' + drawer.row.line} close={() => setDrawer(null)}>
          <div className="meta">
            <div className="row wrap">
              <Tag>{drawer.row.status}</Tag>
            </div>
            <small>{drawer.row.message}</small>
          </div>
          <Record data={drawer.row.payload || {}} />
        </Sheet>
      )}
      {drawer?.kind === 'backup' && (
        <Sheet title="Backup" close={() => setDrawer(null)}>
          <div className="meta">
            <strong>{drawer.row.kind}</strong>
            <small>{drawer.row.payload_society}</small>
            <small>
              {stamp(drawer.row.created_at)} · {drawer.row.actor}
            </small>
          </div>
          <Facts
            rows={[
              ['Kind', drawer.row.kind],
              ['Society', drawer.row.payload_society],
              ['Taken', stamp(drawer.row.created_at)],
              ['Actor', drawer.row.actor],
            ]}
          />
        </Sheet>
      )}
      {drawer?.kind === 'audit' && (
        <Sheet title={drawer.title} close={() => setDrawer(null)}>
          <Record data={drawer.details} />
        </Sheet>
      )}
    </div>
  )
}

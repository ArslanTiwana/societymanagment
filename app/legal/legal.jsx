'use client'
import { useCallback, useEffect, useState } from 'react'
import { Drawer, Panel, Empty, Field, Form, Tag, stamp } from '../kit'

function useOffice(ctx, resource) {
  const { society, actor } = ctx.data
  const staff = !actor.super && !!actor.kind
  const path = '/api/v1/' + resource + '/' + society.slug + '/' + (staff ? 'staff' : 'office')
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
    [drawer, setDrawer] = useState(null)
  useEffect(() => {
    let live = true
    api()
      .then((data) => live && setV(data))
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
      setV(await api({ version: v.version, ...payload }))
      if (!stay) setDrawer(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return { v, busy, error, drawer, setDrawer, save, path }
}

async function fileData(file) {
  if (!file?.size) return null
  const data = await new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1])
    r.onerror = reject
    r.readAsDataURL(file)
  })
  return { label: file.name, name: file.name, mime: file.type || 'application/pdf', data }
}

const STATUSES = ['Open', 'On hold', 'Closed', 'Archived']

export function Legal({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save, path } = useOffice(ctx, 'legal')
  const [tab, setTab] = useState('open')
  if (error && !v) return <Empty>{error}</Empty>
  if (!v) return <Empty>Loading…</Empty>
  const open = v.cases.filter((c) => c.status !== 'Archived')
  const archived = v.cases.filter((c) => c.status === 'Archived')
  const shown = tab === 'archive' ? archived : open
  const selected = shown.find((c) => c.id === ctx.filter) || shown[0]
  const notes = selected ? v.updates.filter((u) => u.case_id === selected.id) : []
  const docs = selected ? v.documents.filter((d) => d.case_id === selected.id) : v.documents.filter((d) => !d.case_id)
  return (
    <div className="stack">
      {error && <p className="error">{error}</p>}
      <p className="lede">
        Track court and legal files for this society. Link documents to a case. Compliance calendars and expiry
        reminders are not part of this register.
      </p>
      <div className="row wrap">
        <button className={'btn' + (tab === 'open' ? ' dark' : '')} type="button" onClick={() => setTab('open')}>
          Cases
        </button>
        <button className={'btn' + (tab === 'archive' ? ' dark' : '')} type="button" onClick={() => setTab('archive')}>
          Archive
        </button>
        {v.rights.create && (
          <>
            <button className="btn" type="button" onClick={() => setDrawer({ kind: 'case' })}>
              New case
            </button>
            <button className="btn" type="button" onClick={() => setDrawer({ kind: 'document', caseId: selected?.id })}>
              Upload document
            </button>
          </>
        )}
      </div>
      <div className="split legal-board">
        <Panel title={tab === 'archive' ? 'Archived cases' : 'Active cases'}>
          {shown.length ? (
            <div>
              {shown.map((c) => (
                <div key={c.id} className={'ap-row' + (selected?.id === c.id ? ' current' : '')}>
                  <span className="grow">
                    {c.reference}
                    <small>{c.subject}</small>
                  </span>
                  <Tag>{c.status}</Tag>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      location.hash = 'legal/' + c.id
                    }}
                  >
                    View
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <Empty>No cases in this list.</Empty>
          )}
        </Panel>
        <Panel
          className="file-card"
          title={selected ? selected.reference : 'Case file'}
          action={
            selected ? (
              <div className="row wrap">
                <Tag>{selected.status}</Tag>
                {v.rights.edit && (
                  <button type="button" className="btn" onClick={() => setDrawer({ kind: 'note', case: selected })}>
                    Add update
                  </button>
                )}
              </div>
            ) : null
          }
        >
          {selected ? (
            <div className="pad file-body">
              <div className="file-meta">
                <strong>{selected.subject}</strong>
                {selected.notes ? <small>{selected.notes}</small> : null}
                <small>Updated {stamp(selected.updated_at)}</small>
              </div>
              {v.rights.edit && (
                <div className="file-block">
                  <h3>Status</h3>
                  <div className="seg wrap">
                    {STATUSES.map((status) => (
                      <button
                        key={status}
                        type="button"
                        className={'btn' + (selected.status === status ? ' dark' : '')}
                        disabled={busy || selected.status === status}
                        onClick={() => save({ op: 'status', id: selected.id, status, caseVersion: selected.version })}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="file-block">
                <h3>Updates</h3>
                {notes.length ? (
                  <ul className="timeline">
                    {notes.map((n) => (
                      <li key={n.id}>
                        <small>
                          {n.actor} · {stamp(n.occurred_at)}
                        </small>
                        <div>{n.body}</div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="quiet-empty">No dated updates yet.</p>
                )}
              </div>
              <div className="file-block">
                <h3>Linked documents</h3>
                {docs.length ? (
                  <ul className="timeline">
                    {docs.map((d) => (
                      <li key={d.id} className="between">
                        <span className="grow">
                          {d.title}
                          <small>
                            {d.name} · {d.actor}
                          </small>
                        </span>
                        <a className="btn" href={path + '?attachment=' + d.id} target="_blank" rel="noreferrer">
                          View
                        </a>
                        {v.rights.delete && (
                          <button type="button" className="bare" onClick={() => save({ op: 'removeDoc', id: d.id })}>
                            Remove
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="quiet-empty">No files linked to this case.</p>
                )}
              </div>
            </div>
          ) : (
            <Empty>Select a case or upload a document to the archive.</Empty>
          )}
        </Panel>
      </div>
      {drawer?.kind === 'case' && (
        <Drawer title="New legal case" busy={busy} close={() => setDrawer(null)} problem={error}>
          <Form busy={busy} cancel={() => setDrawer(null)} onSave={(b) => save({ op: 'case', ...b })}>
            <Field
              name="subject"
              label="Subject"
              maxLength={160}
              placeholder="Boundary wall dispute · Block A"
            />
            <Field
              name="reference"
              label="Reference (optional)"
              maxLength={40}
              required={false}
              placeholder="LEG-2026-0001"
            />
            <label className="field">
              Opening note
              <textarea
                name="notes"
                rows={3}
                maxLength={500}
                placeholder="Counsel engaged. Next hearing date to be recorded."
              />
            </label>
          </Form>
        </Drawer>
      )}
      {drawer?.kind === 'note' && (
        <Drawer title="Case update" busy={busy} close={() => setDrawer(null)} problem={error}>
          <Form
            busy={busy}
            cancel={() => setDrawer(null)}
            onSave={(b) => save({ op: 'note', id: drawer.case.id, caseVersion: drawer.case.version, body: b.body })}
          >
            <label className="field">
              Update
              <textarea
                name="body"
                rows={4}
                required
                maxLength={500}
                placeholder="Written statement filed. Next date is 15 March."
              />
            </label>
          </Form>
        </Drawer>
      )}
      {drawer?.kind === 'document' && (
        <Drawer title="Upload document" busy={busy} close={() => setDrawer(null)} problem={error}>
          <Form
            busy={busy}
            cancel={() => setDrawer(null)}
            onSave={async (b) => {
              const file = await fileData(b.upload)
              await save({ op: 'document', caseId: drawer.caseId || undefined, title: b.title, file })
            }}
          >
            <Field name="title" label="Title" maxLength={120} placeholder="Written statement" />
            <label className="field">
              File (PDF, JPEG, PNG or WebP, 4 MB)
              <input type="file" name="upload" accept=".pdf,image/jpeg,image/png,image/webp" required />
            </label>
          </Form>
        </Drawer>
      )}
    </div>
  )
}

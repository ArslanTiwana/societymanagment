'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { Drawer, Empty, Field, Form, stamp } from '../kit'

function surfaceOf(ctx) {
  if (ctx.resident) return 'resident'
  if (ctx.data?.actor?.kind) return 'staff'
  return 'office'
}

export function InboxBell({ ctx }) {
  const society = ctx.data?.society || ctx.society
  if (!society || society.modules?.['38'] !== 'Enabled') return null
  const path = '/api/v1/inbox/' + society.slug + '/' + surfaceOf(ctx)
  const seen = useRef(new Set())
  const [open, setOpen] = useState(false)
  const [compose, setCompose] = useState(false)
  const [v, setV] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    const r = await fetch(path, { cache: 'no-store' })
    const data = await r.json().catch(() => null)
    if (!r.ok || !data) return
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      for (const n of data.items || []) {
        if (n.unread && !seen.current.has(n.id)) {
          try {
            new Notification(n.title, { body: '', tag: n.id })
          } catch {}
        }
      }
    }
    for (const n of data.items || []) seen.current.add(n.id)
    setV(data)
  }, [path])
  useEffect(() => {
    load()
    const id = setInterval(load, 45000)
    return () => clearInterval(id)
  }, [load])
  async function act(body) {
    if (!v) return
    setError('')
    const r = await fetch(path, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: v.version, ...body }),
    })
    const data = await r.json().catch(() => null)
    if (!r.ok || !data) {
      setError(data?.error || 'Unable to update notices.')
      return data
    }
    setV(data)
    return data
  }
  async function openItem(n) {
    const data = await act({ op: 'read', id: n.id })
    const href = data?.href
    if (href) location.hash = href.slice(1)
    setOpen(false)
  }
  const unread = v?.unread || 0
  return (
    <>
      <button
        type="button"
        className={'ico bell' + (unread ? ' on' : '')}
        aria-label={unread ? unread + ' unread notices' : 'Notifications'}
        onClick={() => setOpen(true)}
      >
        <Bell size={20} />
        {unread > 0 && <i />}
      </button>
      {open && (
        <Drawer title="Notification centre" close={() => setOpen(false)} problem={error}>
          <div className="stack drawer-pad">
            <div className="row wrap" style={{ gap: '0.4rem' }}>
              {unread > 0 && (
                <button type="button" className="btn" onClick={() => act({ op: 'readAll' })}>
                  Mark all read
                </button>
              )}
              {typeof Notification !== 'undefined' && Notification.permission !== 'granted' && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => Notification.requestPermission().then(() => load())}
                >
                  Allow browser alerts
                </button>
              )}
              {v?.rights?.create && (
                <button type="button" className="btn" onClick={() => setCompose(true)}>
                  Send notice
                </button>
              )}
            </div>
            <small>Notices stay in this list even without browser permission. Lock screens show the title only.</small>
            {v?.items?.length ? (
              v.items.map((n) => (
                <div key={n.id} className="ap-row">
                  <span className="grow">
                    {n.title}
                    <small>
                      {stamp(n.created_at)}
                      {n.unread ? ' · Unread' : ''}
                    </small>
                  </span>
                  <button type="button" className="btn" onClick={() => openItem(n)}>
                    View
                  </button>
                </div>
              ))
            ) : (
              <Empty>No notices yet.</Empty>
            )}
          </div>
        </Drawer>
      )}
      {compose && (
        <Drawer title="Send notice" close={() => setCompose(false)} problem={error}>
          <Form
            cancel={() => setCompose(false)}
            onSave={async (b) => {
              await act({ op: 'send', ...b })
              setCompose(false)
            }}
          >
            <Field name="title" label="Title" maxLength={80} placeholder="Water outage in Block C" />
            <label className="field">
              Message
              <textarea
                name="body"
                rows={3}
                required
                maxLength={240}
                placeholder="Supply resumes after 12:00. Stored in the app even without browser alerts."
              />
            </label>
            <label className="field">
              Audience
              <select name="audience" required defaultValue="office">
                <option value="office">Society office</option>
                <option value="staff">Staff</option>
                <option value="residents">Residents</option>
              </select>
            </label>
          </Form>
        </Drawer>
      )}
    </>
  )
}

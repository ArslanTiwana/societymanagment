'use client'
import { useCallback, useEffect, useState } from 'react'
import { Drawer, Panel, Table, Empty, Field, Form, Tag, date } from '../kit'

function surfaceOf(ctx) {
  if (ctx.resident) return 'resident'
  if (ctx.data?.actor?.kind) return 'staff'
  return 'office'
}

function useHub(ctx) {
  const { society } = ctx.data
  const path = '/api/v1/community/' + society.slug + '/' + surfaceOf(ctx)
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
      .then((data) => {
        if (live) {
          setV(data)
          setError('')
        }
      })
      .catch((e) => live && setError(e.message))
    return () => {
      live = false
    }
  }, [api])
  async function save(payload) {
    if (!v) return
    setBusy(true)
    setError('')
    try {
      setV(await api({ version: v.version, ...payload }))
      setDrawer(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return { v, busy, error, drawer, setDrawer, save }
}

function View({ onClick }) {
  return (
    <button type="button" className="btn" onClick={onClick}>
      View
    </button>
  )
}

const TABS = [
  ['news', 'Announcements'],
  ['listings', 'Listings'],
  ['feedback', 'Feedback'],
  ['lost', 'Lost & found'],
  ['polls', 'Polls'],
  ['home', 'Home services'],
  ['book', 'Reservations'],
  ['events', 'Events'],
]

export function CommunityHub({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useHub(ctx)
  const resident = !!ctx.resident
  const [tab, setTab] = useState('news')
  if (error && !v) return <Empty>{error}</Empty>
  if (!v) return <Empty>Loading…</Empty>
  const tabs = TABS.filter(([id]) => {
    if (id === 'listings') return v.features.listings
    if (id === 'events') return v.features.events
    if (id === 'book') return v.features.reservations
    return true
  })
  const voted = Object.fromEntries((v.myVotes || []).map((x) => [x.poll_id, x.choice]))
  const rsvp = new Set((v.invites || []).map((x) => x.event_id || x))
  return (
    <div className="stack">
      {error && <p className="error">{error}</p>}
      <p className="lede">
        Resident services for this society. A listing does not change ownership. An event invitation does not grant
        gate access. Repair work still goes through complaints.
      </p>
      <div className="row wrap" style={{ gap: '0.4rem' }}>
        {tabs.map(([id, label]) => (
          <button key={id} type="button" className={'btn' + (tab === id ? ' dark' : '')} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'news' && (
        <Panel
          title="Society notices"
          action={
            !resident && v.rights.create ? (
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'post' })}>
                Publish
              </button>
            ) : null
          }
        >
          {v.posts.length ? (
            <Table headers={['Notice', 'Status', '']}>
              {v.posts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.title}</b>
                    <small>
                      {p.body} · {date(p.created_at)}
                    </small>
                  </td>
                  <td>
                    <Tag>{p.status}</Tag>
                    {!resident && v.rights.edit && p.status === 'Published' && (
                      <button
                        type="button"
                        className="bare"
                        onClick={() => save({ op: 'withdrawPost', id: p.id, itemVersion: p.version })}
                      >
                        Withdraw
                      </button>
                    )}
                  </td>
                  <td>
                    <View onClick={() => setDrawer({ kind: 'view', section: 'post', item: p })} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No announcements.</Empty>
          )}
        </Panel>
      )}
      {tab === 'listings' && (
        <Panel
          title="Sale and rental listings"
          action={
            (resident || v.rights.create) && (
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'listing' })}>
                New listing
              </button>
            )
          }
        >
          {v.listings.length ? (
            <Table headers={['Property', 'Offer', 'Status', '']}>
              {v.listings.map((l) => (
                <tr key={l.id}>
                  <td>
                    <b>{l.title}</b>
                    <small>
                      {l.address} · {l.person_name}
                    </small>
                    <small>{l.body}</small>
                  </td>
                  <td>{l.kind}</td>
                  <td>
                    <Tag>{l.status}</Tag>
                    {l.status === 'Open' && (resident ? l.person === ctx.data.actor.id : v.rights.edit) && (
                      <button
                        type="button"
                        className="bare"
                        onClick={() => save({ op: 'closeListing', id: l.id, itemVersion: l.version })}
                      >
                        Close
                      </button>
                    )}
                  </td>
                  <td>
                    <View onClick={() => setDrawer({ kind: 'view', section: 'listing', item: l })} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No listings. Closing a listing does not transfer the property.</Empty>
          )}
        </Panel>
      )}
      {tab === 'feedback' && (
        <Panel
          title="Suggestions"
          action={
            resident && (
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'feedback' })}>
                Send feedback
              </button>
            )
          }
        >
          {v.feedback.length ? (
            <Table headers={['From', 'Suggestion', '']}>
              {v.feedback.map((f) => (
                <tr key={f.id}>
                  <td>{f.person_name}</td>
                  <td>
                    <b>{f.title}</b>
                    <small>{f.body}</small>
                  </td>
                  <td>
                    <View onClick={() => setDrawer({ kind: 'view', section: 'feedback', item: f })} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No suggestions yet. Use Complaints for repairs.</Empty>
          )}
        </Panel>
      )}
      {tab === 'lost' && (
        <Panel
          title="Lost and found"
          action={
            resident && (
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'lost' })}>
                Report item
              </button>
            )
          }
        >
          {v.lost.length ? (
            <Table headers={['Item', 'Kind', 'Status', '']}>
              {v.lost.map((l) => (
                <tr key={l.id}>
                  <td>
                    <b>{l.title}</b>
                    <small>
                      {l.person_name} · {l.body}
                    </small>
                  </td>
                  <td>{l.kind}</td>
                  <td>
                    <Tag>{l.status}</Tag>
                    {l.status === 'Open' && (resident ? l.person === ctx.data.actor.id : v.rights.edit) && (
                      <button
                        type="button"
                        className="bare"
                        onClick={() => save({ op: 'closeLost', id: l.id, status: 'Claimed', itemVersion: l.version })}
                      >
                        Mark claimed
                      </button>
                    )}
                  </td>
                  <td>
                    <View onClick={() => setDrawer({ kind: 'view', section: 'lost', item: l })} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No reports.</Empty>
          )}
        </Panel>
      )}
      {tab === 'polls' && (
        <Panel
          title="Community polls"
          action={
            !resident && v.rights.create ? (
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'poll' })}>
                New poll
              </button>
            ) : null
          }
        >
          {v.polls.length ? (
            <div className="stack">
              {v.polls.map((p) => (
                <div key={p.id} className="panel" style={{ padding: '1rem' }}>
                  <div className="between wrap">
                    <b>{p.title}</b>
                    <View onClick={() => setDrawer({ kind: 'view', section: 'poll', item: p })} />
                  </div>
                  <small>
                    {p.votes} responses · {p.status}
                  </small>
                  {resident && p.status === 'Open' ? (
                    <div className="row wrap" style={{ gap: '0.4rem', marginTop: '0.5rem' }}>
                      {(p.options || []).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          className={'btn' + (voted[p.id] === opt ? ' dark' : '')}
                          disabled={busy}
                          onClick={() => save({ op: 'vote', id: p.id, choice: opt })}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <small>{(p.options || []).join(' · ')}</small>
                  )}
                  {!resident && v.rights.edit && p.status === 'Open' && (
                    <button
                      type="button"
                      className="bare"
                      onClick={() => save({ op: 'closePoll', id: p.id, itemVersion: p.version })}
                    >
                      Close poll
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <Empty>No polls. Cooperative elections stay outside this platform.</Empty>
          )}
        </Panel>
      )}
      {tab === 'home' && (
        <Panel
          title="Home services"
          action={
            (resident || v.rights.create) && (
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'home' })}>
                Request visit
              </button>
            )
          }
        >
          {v.visits.length ? (
            <Table headers={['Request', 'When', 'Status', '']}>
              {v.visits.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.title}</b>
                    <small>
                      {r.address} · {r.full_name}
                    </small>
                  </td>
                  <td>{r.due_at ? date(r.due_at) : '—'}</td>
                  <td>
                    <Tag>{r.status}</Tag>
                    {resident && r.status === 'Open' && (
                      <button type="button" className="bare" onClick={() => save({ op: 'withdraw', id: r.id })}>
                        Cancel
                      </button>
                    )}
                  </td>
                  <td>
                    <View onClick={() => setDrawer({ kind: 'view', section: 'home', item: r })} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No home visits. Future visits cancel if the household leaves.</Empty>
          )}
        </Panel>
      )}
      {tab === 'book' && (
        <Panel
          title="Facility reservations"
          action={
            (resident || v.rights.create) && v.facilities.length > 0 && (
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'reserve' })}>
                Book facility
              </button>
            )
          }
        >
          {v.bookings.length ? (
            <Table headers={['Booking', 'When', 'Status', '']}>
              {v.bookings.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.title}</b>
                    <small>
                      {r.details?.facility_name || r.address} · {r.full_name}
                    </small>
                  </td>
                  <td>{r.due_at ? date(r.due_at) : '—'}</td>
                  <td>
                    <Tag>{r.status}</Tag>
                    {resident && r.status === 'Open' && (
                      <button type="button" className="bare" onClick={() => save({ op: 'withdraw', id: r.id })}>
                        Cancel
                      </button>
                    )}
                  </td>
                  <td>
                    <View onClick={() => setDrawer({ kind: 'view', section: 'reserve', item: r })} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>
              {v.facilities.length ? 'No reservations.' : 'Register a shared facility in Parks before booking.'}
            </Empty>
          )}
        </Panel>
      )}
      {tab === 'events' && (
        <Panel
          title="Community events"
          action={
            !resident && v.rights.create ? (
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'event' })}>
                New event
              </button>
            ) : null
          }
        >
          {v.events.length ? (
            <Table headers={['Event', 'Date', '', '']}>
              {v.events.map((e) => (
                <tr key={e.id}>
                  <td>
                    <b>{e.title}</b>
                    <small>
                      {e.venue} · {e.body}
                    </small>
                    <small>{e.guests} invitations (not gate passes)</small>
                  </td>
                  <td>{e.starts_on}</td>
                  <td>
                    <Tag>{e.status}</Tag>
                    {resident && e.status === 'Open' && !rsvp.has(e.id) && (
                      <button type="button" className="btn" onClick={() => save({ op: 'rsvp', id: e.id })}>
                        RSVP
                      </button>
                    )}
                    {!resident && v.rights.edit && e.status === 'Open' && (
                      <>
                        <button type="button" className="bare" onClick={() => setDrawer({ kind: 'invite', event: e })}>
                          Invite
                        </button>
                        <button
                          type="button"
                          className="bare"
                          onClick={() => save({ op: 'cancelEvent', id: e.id, itemVersion: e.version })}
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </td>
                  <td>
                    <View onClick={() => setDrawer({ kind: 'view', section: 'event', item: e })} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No events.</Empty>
          )}
        </Panel>
      )}
      {drawer && (
        <Drawer
          title={
            {
              post: 'Society announcement',
              listing: 'Property listing',
              feedback: 'Suggestion',
              lost: 'Lost or found',
              poll: 'Community poll',
              home: 'Home service visit',
              reserve: 'Facility reservation',
              event: 'Community event',
              invite: 'Invite resident',
              view: 'Details',
            }[drawer.kind]
          }
          busy={busy}
          close={() => setDrawer(null)}
          problem={error}
        >
          {drawer.kind === 'view' && (
            <div className="stack drawer-pad">
              <div className="between wrap">
                <b>{drawer.item.title}</b>
                {drawer.item.status ? <Tag>{drawer.item.status}</Tag> : null}
              </div>
              {drawer.item.kind ? <small>{drawer.item.kind}</small> : null}
              {drawer.item.address ? <small>{drawer.item.address}</small> : null}
              {drawer.item.person_name || drawer.item.full_name ? (
                <small>{drawer.item.person_name || drawer.item.full_name}</small>
              ) : null}
              {drawer.item.venue ? <small>{drawer.item.venue}</small> : null}
              {drawer.item.starts_on ? <small>{drawer.item.starts_on}</small> : null}
              {drawer.item.due_at ? <small>{date(drawer.item.due_at)}</small> : null}
              {drawer.item.body ? <p>{drawer.item.body}</p> : null}
              {drawer.section === 'poll' ? <small>{(drawer.item.options || []).join(' · ')}</small> : null}
              {drawer.item.details?.facility_name ? <small>{drawer.item.details.facility_name}</small> : null}
              <div className="foot row">
                <button type="button" className="btn" onClick={() => setDrawer(null)}>
                  Close
                </button>
              </div>
            </div>
          )}
          {drawer.kind === 'post' && (
            <Form busy={busy} cancel={() => setDrawer(null)} onSave={(b) => save({ op: 'post', ...b })}>
              <Field name="title" label="Title" maxLength={120} placeholder="Water tanker hours this week" />
              <label className="field">
                Notice
                <textarea
                  name="body"
                  rows={5}
                  required
                  maxLength={800}
                  placeholder="Tankers will refill Block C between 09:00 and 12:00 Asia/Karachi."
                />
              </label>
            </Form>
          )}
          {drawer.kind === 'listing' && (
            <Form busy={busy} cancel={() => setDrawer(null)} onSave={(b) => save({ op: 'listing', ...b })}>
              <label className="field">
                Property
                <select name="property" required>
                  {v.properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.address}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Offer
                <select name="kind" required>
                  <option>Sale</option>
                  <option>Rent</option>
                </select>
              </label>
              <Field name="title" label="Title" maxLength={120} placeholder="Upper floor for rent" />
              <label className="field">
                Details
                <textarea
                  name="body"
                  rows={3}
                  required
                  maxLength={500}
                  placeholder="Two bedrooms, independent entry. This listing does not start a tenancy."
                />
              </label>
              <small>This notice does not change ownership or start a tenancy.</small>
            </Form>
          )}
          {drawer.kind === 'feedback' && (
            <Form busy={busy} cancel={() => setDrawer(null)} onSave={(b) => save({ op: 'feedback', ...b })}>
              <Field name="title" label="Subject" maxLength={120} placeholder="Park benches" />
              <label className="field">
                Suggestion
                <textarea
                  name="body"
                  rows={4}
                  required
                  maxLength={800}
                  placeholder="Need more shade along the walking path. Use Complaints for repairs."
                />
              </label>
            </Form>
          )}
          {drawer.kind === 'lost' && (
            <Form busy={busy} cancel={() => setDrawer(null)} onSave={(b) => save({ op: 'lost', ...b })}>
              <label className="field">
                Type
                <select name="kind" required>
                  <option>Lost</option>
                  <option>Found</option>
                </select>
              </label>
              <Field name="title" label="Item" maxLength={120} placeholder="Blue umbrella" />
              <label className="field">
                Details
                <textarea
                  name="body"
                  rows={3}
                  required
                  maxLength={500}
                  placeholder="Left near the mosque after Friday prayer."
                />
              </label>
            </Form>
          )}
          {drawer.kind === 'poll' && (
            <Form busy={busy} cancel={() => setDrawer(null)} onSave={(b) => save({ op: 'poll', ...b })}>
              <Field name="title" label="Question" maxLength={160} placeholder="Preferred park lighting hours" />
              <label className="field">
                Options (one per line)
                <textarea name="options" rows={4} required placeholder={'Sunset to 21:00\nSunset to 22:00'} />
              </label>
            </Form>
          )}
          {drawer.kind === 'home' && (
            <Form busy={busy} cancel={() => setDrawer(null)} onSave={(b) => save({ op: 'home', ...b })}>
              <label className="field">
                Property
                <select name="property" required>
                  {v.properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.address}
                    </option>
                  ))}
                </select>
              </label>
              <Field name="title" label="Service needed" maxLength={150} placeholder="Plumbing" />
              <Field name="date" label="Preferred time" type="datetime-local" />
            </Form>
          )}
          {drawer.kind === 'reserve' && (
            <Form busy={busy} cancel={() => setDrawer(null)} onSave={(b) => save({ op: 'reserve', ...b })}>
              <label className="field">
                Property
                <select name="property" required>
                  {v.properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.address}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Facility
                <select name="facilityId" required>
                  {v.facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <Field name="title" label="Purpose" maxLength={150} required={false} placeholder="Birthday gathering" />
              <Field name="date" label="Start" type="datetime-local" />
            </Form>
          )}
          {drawer.kind === 'event' && (
            <Form busy={busy} cancel={() => setDrawer(null)} onSave={(b) => save({ op: 'event', ...b })}>
              <Field name="title" label="Title" maxLength={120} placeholder="Community clean-up" />
              <Field name="venue" label="Venue" maxLength={120} required={false} placeholder="Park lawn" />
              <Field name="startsOn" label="Date" type="date" />
              <label className="field">
                Details
                <textarea
                  name="body"
                  rows={3}
                  required
                  maxLength={500}
                  placeholder="Bring gloves. An invitation does not grant gate access."
                />
              </label>
            </Form>
          )}
          {drawer.kind === 'invite' && (
            <Form
              busy={busy}
              cancel={() => setDrawer(null)}
              onSave={(b) => save({ op: 'invite', id: drawer.event.id, person: b.person })}
            >
              <label className="field">
                Resident
                <select name="person" required>
                  {v.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </select>
              </label>
              <small>An invitation is not a gate pass.</small>
            </Form>
          )}
        </Drawer>
      )}
    </div>
  )
}

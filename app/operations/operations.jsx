'use client'
import { useCallback, useEffect, useState } from 'react'
import { Drawer, Panel, Table, Empty, Field, Form, Tag, stamp } from '../kit'

const ASSET_KINDS = ['Streetlight', 'Pump', 'Tube well', 'Tank', 'Generator', 'Transformer', 'Road', 'Gate', 'Other']
const FACILITY_KINDS = ['Playground', 'Park', 'Greenbelt', 'Community hall', 'Sports court', 'Mosque']
const WATER_KINDS = ['Tube well', 'Pump', 'Tank']
const DAY_PRESETS = [
  { value: 'Mon,Wed,Fri', label: 'Mon, Wed, Fri' },
  { value: 'Tue,Thu,Sat', label: 'Tue, Thu, Sat' },
  { value: 'Mon,Tue,Wed,Thu,Fri', label: 'Weekdays' },
  { value: 'Sat,Sun', label: 'Weekend' },
  { value: 'Mon,Tue,Wed,Thu,Fri,Sat,Sun', label: 'Daily' },
]
const TASKS = ['Gardening', 'Cleaning', 'Safety inspection', 'Repairs', 'Irrigation']
const WORK_STAGES = ['Open', 'In progress', 'Waiting']
const TICKET_STAGES = ['Open', 'In progress', 'Waiting']

function Choice({ label, name, options, placeholder, defaultValue = '', required = false }) {
  return (
    <label className="field">
      {label}
      <select name={name} required={required} defaultValue={defaultValue}>
        {placeholder != null && (
          <option value="" disabled={required && !defaultValue}>
            {placeholder}
          </option>
        )}
        {options.map((o) => {
          const value = typeof o === 'string' ? o : o.value
          const text = typeof o === 'string' ? o : o.label
          return (
            <option key={value} value={value}>
              {text}
            </option>
          )
        })}
      </select>
    </label>
  )
}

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
      if (!r.ok || !data) {
        const hint =
          r.status >= 500
            ? ' If this mentions a missing column, run npm run db:migrate (migration 015).'
            : ''
        throw Error((data?.error || 'Unable to load.') + hint)
      }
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
        if (live) setV(data)
      })
      .catch((e) => {
        if (live) setError(e.message)
      })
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
  return { v, busy, error, drawer, setDrawer, save }
}

function Ready({ v, error, children }) {
  if (error && !v) return <Empty>{error}</Empty>
  if (!v) return <Empty>Loading…</Empty>
  return children(v)
}

function Toolbar({ children }) {
  return (
    <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
      {children}
    </div>
  )
}

function ConfirmRemove({ drawer, busy, error, close, save }) {
  if (drawer?.kind !== 'remove') return null
  return (
    <Drawer title={drawer.title} busy={busy} close={close} problem={error}>
      <Form busy={busy} cancel={close} label="Remove" onSave={() => save(drawer.payload)}>
        <p>{drawer.message}</p>
      </Form>
    </Drawer>
  )
}

function Remove({ allow, label, title, message, payload, open }) {
  if (!allow) return null
  return (
    <button
      type="button"
      className="bare"
      onClick={() => open({ kind: 'remove', title, message, payload })}
    >
      {label || 'Remove'}
    </button>
  )
}

export function Complaints({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useOffice(ctx, 'complaints')
  return (
    <Ready v={v} error={error}>
      {(data) => (
        <div className="stack">
          {error && <p className="error">{error}</p>}
          {data.rights.create && (
            <Toolbar>
              <button className="btn" onClick={() => setDrawer({ kind: 'create' })}>
                New ticket
              </button>
            </Toolbar>
          )}
          <Panel title="Complaints register">
            {data.tickets.length ? (
              <Table headers={['Reference', 'Property', 'Status', 'Stage', 'Priority', '']}>
                {data.tickets.map((t) => (
                  <tr key={t.id}>
                    <td>{t.reference || '—'}</td>
                    <td>
                      {t.address}
                      <small>{t.title}</small>
                    </td>
                    <td>{t.status}</td>
                    <td>{t.stage || '—'}</td>
                    <td>{t.details?.priority || '—'}</td>
                    <td>
                      <button className="bare" onClick={() => setDrawer({ kind: 'ticket', ticket: t })}>
                        Open
                      </button>
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove ticket"
                        message={'Remove ' + (t.reference || t.title) + '? Linked work orders and attachments will also be removed.'}
                        payload={{ op: 'remove', id: t.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No tickets yet.</Empty>
            )}
          </Panel>
          {drawer?.kind === 'create' && (
            <Drawer title="New ticket" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form busy={busy} cancel={() => setDrawer(null)} label="Save ticket" onSave={(f) => save({ op: 'create', ...f })}>
                <Choice
                  label="Property"
                  name="property"
                  required
                  placeholder="Choose property"
                  options={(data.properties || []).map((p) => ({ value: p.id, label: p.address }))}
                />
                <Field label="Description" name="title" placeholder="Low water pressure" required />
                <Field label="Location" name="location" placeholder="Block D · Street 2" required={false} />
                {(data.categories || []).length > 0 && (
                  <Choice
                    label="Category"
                    name="category"
                    placeholder="Unassigned"
                    options={data.categories.map((c) => ({ value: c.id, label: c.name }))}
                  />
                )}
                <Choice label="Priority" name="priority" defaultValue="Normal" options={data.priorities} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'ticket' && (
            <Drawer title={drawer.ticket.reference || 'Ticket'} busy={busy} close={() => setDrawer(null)} problem={error}>
              <div className="stack">
                <div className="meta">
                  <strong>{drawer.ticket.title}</strong>
                  <small>{drawer.ticket.address}</small>
                  <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                    <Tag>{drawer.ticket.status}</Tag>
                    {drawer.ticket.stage && <Tag>{drawer.ticket.stage}</Tag>}
                    {drawer.ticket.details?.priority && <Tag>{drawer.ticket.details.priority}</Tag>}
                    {drawer.ticket.late && <Tag tone="wait">Past deadline</Tag>}
                  </div>
                </div>
                {(drawer.ticket.details?.updates || []).length > 0 && (
                  <ul className="log">
                    {(drawer.ticket.details.updates || []).slice(-8).map((u, i) => (
                      <li key={i}>
                        {u.text}
                        <small>
                          {u.actor}
                          {u.at ? ' · ' + stamp(u.at) : ''}
                        </small>
                      </li>
                    ))}
                  </ul>
                )}
                {data.rights.edit && drawer.ticket.status !== 'Closed' && (
                  <Form
                    busy={busy}
                    cancel={() => setDrawer(null)}
                    label="Save"
                    onSave={(f) => {
                      if (f.action === 'close')
                        return save({ op: 'close', id: drawer.ticket.id, note: f.note || 'Resolved' })
                      if (f.action === 'escalate') return save({ op: 'escalate', id: drawer.ticket.id })
                      return save({
                        op: 'progress',
                        id: drawer.ticket.id,
                        stage: f.stage,
                        note: f.note || undefined,
                      })
                    }}
                  >
                    <Choice
                      label="Stage"
                      name="stage"
                      options={TICKET_STAGES}
                      defaultValue={TICKET_STAGES.includes(drawer.ticket.stage) ? drawer.ticket.stage : 'Open'}
                    />
                    <Field label="Note" name="note" placeholder="Visited site, parts ordered" required={false} />
                    <Choice
                      label="Action"
                      name="action"
                      defaultValue="save"
                      options={[
                        { value: 'save', label: 'Save stage' },
                        { value: 'escalate', label: 'Escalate' },
                        { value: 'close', label: 'Close ticket' },
                      ]}
                    />
                  </Form>
                )}
                {data.rights.edit && drawer.ticket.status === 'Closed' && (
                  <button className="btn" disabled={busy} onClick={() => save({ op: 'reopen', id: drawer.ticket.id })}>
                    Reopen
                  </button>
                )}
              </div>
            </Drawer>
          )}
          <ConfirmRemove drawer={drawer} busy={busy} error={error} close={() => setDrawer(null)} save={save} />
        </div>
      )}
    </Ready>
  )
}

export function Workorders({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useOffice(ctx, 'workorders')
  return (
    <Ready v={v} error={error}>
      {(data) => (
        <div className="stack">
          {error && <p className="error">{error}</p>}
          {data.rights.create && (
            <Toolbar>
              <button className="btn" onClick={() => setDrawer({ kind: 'create' })}>
                New work order
              </button>
            </Toolbar>
          )}
          <Panel title="Field work orders">
            {data.orders.length ? (
              <Table headers={['#', 'Title', 'Ticket', 'Assigned', 'Scheduled', 'Status', '']}>
                {data.orders.map((o) => (
                  <tr key={o.id}>
                    <td>{o.id}</td>
                    <td>{o.title}</td>
                    <td>{o.ticket_ref || '—'}</td>
                    <td>{o.assignee_name || '—'}</td>
                    <td>{o.field?.scheduled || '—'}</td>
                    <td>{o.stage}</td>
                    <td>
                      {!o.resolved_at && (
                        <button className="bare" onClick={() => setDrawer({ kind: 'order', order: o })}>
                          Update
                        </button>
                      )}
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove work order"
                        message={'Remove work order #' + o.id + ' · ' + o.title + '?'}
                        payload={{ op: 'remove', id: o.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No work orders.</Empty>
            )}
          </Panel>
          {drawer?.kind === 'create' && (
            <Drawer title="New work order" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Create"
                onSave={(f) =>
                  save({
                    op: 'create',
                    ticketWorkId: Number(f.ticketWorkId),
                    title: f.title,
                    date: f.date || undefined,
                    assignee: f.assignee || undefined,
                    stage: f.stage,
                  })
                }
              >
                <Choice
                  label="Open complaint"
                  name="ticketWorkId"
                  required
                  placeholder="Choose ticket"
                  options={(data.tickets || [])
                    .filter((t) => t.work_id && t.status !== 'Closed')
                    .map((t) => ({
                      value: String(t.work_id),
                      label: (t.reference || t.title) + ' · ' + t.address,
                    }))}
                />
                <Field label="Title" name="title" placeholder="Replace fitting" required />
                <Field label="Schedule date" name="date" type="date" required={false} />
                <Choice
                  label="Assign employee"
                  name="assignee"
                  placeholder="Unassigned"
                  options={(data.staff || []).map((p) => ({ value: p.id, label: p.full_name }))}
                />
                <Choice label="Status" name="stage" defaultValue="Open" options={data.stages || WORK_STAGES} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'order' && (
            <Drawer title={'Work order #' + drawer.order.id} busy={busy} close={() => setDrawer(null)} problem={error}>
              <div className="stack">
                <div className="meta">
                  <strong>{drawer.order.title}</strong>
                  <small>
                    {drawer.order.ticket_ref || 'No ticket'}
                    {drawer.order.address ? ' · ' + drawer.order.address : ''}
                  </small>
                </div>
                {data.rights.edit && (
                  <Form
                    busy={busy}
                    cancel={() => setDrawer(null)}
                    label="Save schedule"
                    onSave={(f) =>
                      save({
                        op: 'schedule',
                        id: drawer.order.id,
                        date: f.date || undefined,
                        assignee: f.assignee || undefined,
                        stage: f.stage,
                      })
                    }
                  >
                    <Field
                      label="Schedule date"
                      name="date"
                      type="date"
                      defaultValue={drawer.order.field?.scheduled || ''}
                      required={false}
                    />
                    <Choice
                      label="Assign employee"
                      name="assignee"
                      placeholder="Keep current"
                      defaultValue={drawer.order.assigned_to || ''}
                      options={(data.staff || []).map((p) => ({ value: p.id, label: p.full_name }))}
                    />
                    <Choice
                      label="Status"
                      name="stage"
                      defaultValue={WORK_STAGES.includes(drawer.order.stage) ? drawer.order.stage : 'Open'}
                      options={data.stages || WORK_STAGES}
                    />
                  </Form>
                )}
                {data.rights.edit && (
                  <Form
                    busy={busy}
                    cancel={() => setDrawer(null)}
                    label="Add materials"
                    onSave={(f) =>
                      save({
                        op: 'report',
                        id: drawer.order.id,
                        material: f.material,
                        qty: Number(f.qty || 1),
                        cost: Number(f.cost || 0),
                      })
                    }
                  >
                    <Field label="Material" name="material" placeholder="LED unit" required />
                    <Field label="Quantity" name="qty" type="number" defaultValue="1" required={false} />
                    <Field label="Cost (PKR)" name="cost" type="number" defaultValue="0" placeholder="0" required={false} />
                  </Form>
                )}
                {data.rights.approve && (
                  <Form
                    busy={busy}
                    cancel={() => setDrawer(null)}
                    label="Verify completion"
                    onSave={(f) =>
                      save({
                        op: 'verify',
                        id: drawer.order.id,
                        assetId: f.assetId || undefined,
                        note: f.note || 'Field repair',
                      })
                    }
                  >
                    <Choice
                      label="Link asset (optional)"
                      name="assetId"
                      placeholder="No asset"
                      options={(data.assets || []).map((a) => ({
                        value: a.id,
                        label: a.name + ' · ' + a.qr_code,
                      }))}
                    />
                    <Field label="Verification note" name="note" placeholder="Work completed on site" required={false} />
                  </Form>
                )}
              </div>
            </Drawer>
          )}
          <ConfirmRemove drawer={drawer} busy={busy} error={error} close={() => setDrawer(null)} save={save} />
        </div>
      )}
    </Ready>
  )
}

export function Assets({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useOffice(ctx, 'assets')
  return (
    <Ready v={v} error={error}>
      {(data) => (
        <div className="stack">
          {error && <p className="error">{error}</p>}
          <Toolbar>
            {data.rights.create && (
              <button className="btn" onClick={() => setDrawer({ kind: 'asset' })}>
                Register asset
              </button>
            )}
            {data.rights.view && (
              <button className="btn" onClick={() => setDrawer({ kind: 'scan' })}>
                Look up QR
              </button>
            )}
          </Toolbar>
          <Panel title="Infrastructure register">
            {data.assets.length ? (
              <Table headers={['Name', 'Kind', 'QR', 'Warranty', 'Repairs', '']}>
                {data.assets.map((a) => (
                  <tr key={a.id}>
                    <td>
                      {a.name}
                      <small>{a.map_ref || '—'}</small>
                    </td>
                    <td>{a.kind}</td>
                    <td>{a.qr_code}</td>
                    <td>{a.warranty_ends || '—'}</td>
                    <td>Rs {(a.repair_cost || 0).toLocaleString('en-PK')}</td>
                    <td>
                      {data.rights.edit && (
                        <button className="bare" onClick={() => save({ op: 'dispose', id: a.id })}>
                          Dispose
                        </button>
                      )}
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove asset"
                        message={'Remove ' + a.name + '? Repair history for this asset will also be removed.'}
                        payload={{ op: 'remove', id: a.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No assets yet.</Empty>
            )}
          </Panel>
          {data.repairs?.length > 0 && (
            <Panel title="Repair history">
              <Table headers={['Asset', 'Work order', 'Cost', 'Date']}>
                {data.repairs.map((r) => (
                  <tr key={r.id}>
                    <td>{r.asset_name}</td>
                    <td>{r.work_title}</td>
                    <td>Rs {r.cost_pkr.toLocaleString('en-PK')}</td>
                    <td>{r.repaired_at}</td>
                  </tr>
                ))}
              </Table>
            </Panel>
          )}
          {drawer?.kind === 'asset' && (
            <Drawer title="Register asset" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save asset"
                onSave={(f) =>
                  save({
                    op: 'asset',
                    name: f.name,
                    kind: f.kind,
                    qrCode: f.qrCode,
                    mapRef: f.mapRef || undefined,
                    maintenanceSchedule: f.maintenanceSchedule || undefined,
                    warrantyEnds: f.warrantyEnds || null,
                    purchase: {
                      vendor: f.vendor || '',
                      amount: Number(f.amount || 0),
                      date: f.purchaseDate || '',
                    },
                  })
                }
              >
                <Field label="Name" name="name" placeholder="Streetlight Block D-2" required />
                <Choice label="Kind" name="kind" defaultValue="Streetlight" options={ASSET_KINDS} />
                <Field label="QR code" name="qrCode" placeholder="SL-D-2" required />
                <Field label="Map reference" name="mapRef" placeholder="Sector 1 · Block D" required={false} />
                <Field label="Vendor" name="vendor" placeholder="Supplier name" required={false} />
                <Field label="Purchase amount (PKR)" name="amount" type="number" placeholder="0" required={false} />
                <Field label="Purchase date" name="purchaseDate" type="date" required={false} />
                <Field label="Warranty ends" name="warrantyEnds" type="date" required={false} />
                <Choice
                  label="Maintenance"
                  name="maintenanceSchedule"
                  placeholder="None"
                  options={['Weekly', 'Monthly', 'Quarterly', 'Yearly']}
                />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'scan' && (
            <Drawer title="Look up QR" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Find"
                onSave={(f) => save({ op: 'scan', qrCode: f.qrCode }, { stay: true })}
              >
                <Field label="QR code" name="qrCode" placeholder="SL-D-2" required />
              </Form>
              {data.asset && (
                <div className="meta">
                  <strong>{data.asset.name}</strong>
                  <small>
                    {data.asset.kind} · {data.asset.qr_code}
                  </small>
                </div>
              )}
            </Drawer>
          )}
          <ConfirmRemove drawer={drawer} busy={busy} error={error} close={() => setDrawer(null)} save={save} />
        </div>
      )}
    </Ready>
  )
}

export function Sanitation({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useOffice(ctx, 'sanitation')
  return (
    <Ready v={v} error={error}>
      {(data) => (
        <div className="stack">
          {error && <p className="error">{error}</p>}
          {data.rights.create && (
            <Toolbar>
              <button className="btn" onClick={() => setDrawer({ kind: 'route' })}>
                Add route
              </button>
            </Toolbar>
          )}
          <Panel title="Collection routes">
            {data.routes.length ? (
              <Table headers={['Route', 'Area', 'Days', 'Vehicle', '']}>
                {data.routes.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td>{r.area}</td>
                    <td>{(r.schedule_days || []).join(', ')}</td>
                    <td>{r.vehicle || '—'}</td>
                    <td>
                      {data.rights.edit && (
                        <button className="bare" onClick={() => save({ op: 'run', routeId: r.id })}>
                          Log today’s run
                        </button>
                      )}
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove route"
                        message={'Remove ' + r.name + '? Logged runs for this route will also be removed.'}
                        payload={{ op: 'remove', kind: 'route', id: r.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No routes.</Empty>
            )}
          </Panel>
          <Panel title="Recent runs">
            {data.runs.length ? (
              <Table headers={['Route', 'Date', 'Status', 'Missed', '']}>
                {data.runs.map((r) => (
                  <tr key={r.id}>
                    <td>{r.route_name}</td>
                    <td>{r.run_date}</td>
                    <td>{r.status}</td>
                    <td>{r.missed ? 'Yes' : 'No'}</td>
                    <td>
                      {data.rights.edit && !r.missed && (
                        <button
                          className="bare"
                          onClick={() => save({ op: 'missed', runId: r.id, ticket: true, note: 'Missed pickup' })}
                        >
                          Missed + ticket
                        </button>
                      )}
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove run"
                        message={'Remove the ' + r.run_date + ' run for ' + r.route_name + '?'}
                        payload={{ op: 'remove', kind: 'run', id: r.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No runs logged yet.</Empty>
            )}
          </Panel>
          {drawer?.kind === 'route' && (
            <Drawer title="New route" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) =>
                  save({
                    op: 'route',
                    name: f.name,
                    area: f.area,
                    days: f.days.split(',').map((d) => d.trim()).filter(Boolean),
                    vehicle: f.vehicle,
                    crew: f.crew ? f.crew.split(',').map((d) => d.trim()).filter(Boolean) : [],
                  })
                }
              >
                <Field label="Route name" name="name" placeholder="Block C morning" required />
                <Field label="Area" name="area" placeholder="Block C" required />
                <Choice label="Schedule days" name="days" defaultValue="Mon,Wed,Fri" options={DAY_PRESETS} />
                <Field label="Vehicle" name="vehicle" placeholder="Truck 3" required={false} />
                <Field label="Crew" name="crew" placeholder="Crew A, Crew B" required={false} />
              </Form>
            </Drawer>
          )}
          <ConfirmRemove drawer={drawer} busy={busy} error={error} close={() => setDrawer(null)} save={save} />
        </div>
      )}
    </Ready>
  )
}

export function WaterSupply({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useOffice(ctx, 'water')
  const areas = (data) => data.areas.map((a) => ({ value: a.id, label: a.name }))
  return (
    <Ready v={v} error={error}>
      {(data) => (
        <div className="stack">
          {error && <p className="error">{error}</p>}
          <Toolbar>
            {data.rights.create && (
              <>
                <button className="btn" onClick={() => setDrawer({ kind: 'area' })}>
                  Add area
                </button>
                <button className="btn" onClick={() => setDrawer({ kind: 'point' })}>
                  Add well / pump / tank
                </button>
                <button className="btn" onClick={() => setDrawer({ kind: 'tanker' })}>
                  Tanker request
                </button>
              </>
            )}
            {data.rights.edit && (
              <>
                <button className="btn" onClick={() => setDrawer({ kind: 'schedule' })}>
                  Supply window
                </button>
                <button className="btn" onClick={() => setDrawer({ kind: 'outage' })}>
                  Record outage
                </button>
              </>
            )}
          </Toolbar>
          <Panel title="Water areas">
            {data.areas.length ? (
              <Table headers={['Area', 'Windows', '']}>
                {data.areas.map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}</td>
                    <td>{data.schedules.filter((s) => s.area_id === a.id).length}</td>
                    <td>
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove water area"
                        message={
                          'Remove ' +
                          a.name +
                          '? Supply windows and outages for this area will also be removed. Wells and tanker requests stay, without an area.'
                        }
                        payload={{ op: 'remove', kind: 'area', id: a.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No water areas.</Empty>
            )}
          </Panel>
          <Panel title="Wells, pumps and tanks">
            {data.points.length ? (
              <Table headers={['Name', 'Kind', 'Area', '']}>
                {data.points.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{p.kind}</td>
                    <td>{p.area_name || '—'}</td>
                    <td>
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove water point"
                        message={'Remove ' + p.name + '?'}
                        payload={{ op: 'remove', kind: 'point', id: p.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No water points.</Empty>
            )}
          </Panel>
          <Panel title="Tanker requests">
            {data.tankers.length ? (
              <Table headers={['Address', 'Status', '']}>
                {data.tankers.map((t) => (
                  <tr key={t.id}>
                    <td>{t.address}</td>
                    <td>{t.status}</td>
                    <td>
                      {data.rights.edit && t.status === 'Requested' && (
                        <button className="bare" onClick={() => save({ op: 'dispatch', id: t.id })}>
                          Dispatch
                        </button>
                      )}
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove tanker request"
                        message={'Remove the tanker request for ' + t.address + '?'}
                        payload={{ op: 'remove', kind: 'tanker', id: t.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No tanker requests.</Empty>
            )}
          </Panel>
          <Panel title="Active outages">
            {data.outages.length ? (
              <Table headers={['Area', 'Title', '']}>
                {data.outages.map((o) => (
                  <tr key={o.id}>
                    <td>{o.area_name}</td>
                    <td>{o.title}</td>
                    <td>
                      {data.rights.edit && (
                        <button className="bare" onClick={() => save({ op: 'closeOutage', id: o.id })}>
                          Close
                        </button>
                      )}
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove outage"
                        message={'Remove the outage “' + o.title + '”?'}
                        payload={{ op: 'remove', kind: 'outage', id: o.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No active outages.</Empty>
            )}
          </Panel>
          {drawer?.kind === 'area' && (
            <Drawer title="New water area" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form busy={busy} cancel={() => setDrawer(null)} label="Save" onSave={(f) => save({ op: 'area', name: f.name })}>
                <Field label="Area name" name="name" placeholder="Block C" required />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'point' && (
            <Drawer title="Water point" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) => save({ op: 'point', name: f.name, kind: f.kind, areaId: f.areaId || undefined })}
              >
                <Field label="Name" name="name" placeholder="Block C tube well" required />
                <Choice label="Kind" name="kind" defaultValue="Pump" options={WATER_KINDS} />
                <Choice label="Area" name="areaId" placeholder="None" options={areas(data)} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'schedule' && (
            <Drawer title="Supply window" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) => save({ op: 'schedule', areaId: f.areaId, label: f.label, starts: f.starts, ends: f.ends })}
              >
                <Choice
                  label="Area"
                  name="areaId"
                  required
                  defaultValue={data.areas[0]?.id || ''}
                  placeholder="Choose area"
                  options={areas(data)}
                />
                <Choice label="Window" name="label" defaultValue="Morning" options={['Morning', 'Afternoon', 'Evening']} />
                <Field label="Starts" name="starts" type="time" defaultValue="06:00" required />
                <Field label="Ends" name="ends" type="time" defaultValue="09:00" required />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'tanker' && (
            <Drawer title="Tanker request" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Request"
                onSave={(f) => save({ op: 'tanker', areaId: f.areaId || undefined, address: f.address })}
              >
                <Choice label="Area" name="areaId" placeholder="Unspecified" options={areas(data)} />
                <Field label="Address" name="address" placeholder="Block C · Street 8 · House 12" required />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'outage' && (
            <Drawer title="Outage notice" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Publish"
                onSave={(f) => save({ op: 'outage', areaId: f.areaId, title: f.title, message: f.message })}
              >
                <Choice
                  label="Area"
                  name="areaId"
                  required
                  defaultValue={data.areas[0]?.id || ''}
                  placeholder="Choose area"
                  options={areas(data)}
                />
                <Field label="Title" name="title" placeholder="Pump maintenance" required />
                <Field label="Message" name="message" placeholder="Water supply interrupted in this area." required />
              </Form>
            </Drawer>
          )}
          <ConfirmRemove drawer={drawer} busy={busy} error={error} close={() => setDrawer(null)} save={save} />
        </div>
      )}
    </Ready>
  )
}

export function SharedFacilities({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useOffice(ctx, 'facilities')
  return (
    <Ready v={v} error={error}>
      {(data) => (
        <div className="stack">
          {error && <p className="error">{error}</p>}
          {data.rights.create && (
            <Toolbar>
              <button className="btn" onClick={() => setDrawer({ kind: 'facility' })}>
                Add facility
              </button>
            </Toolbar>
          )}
          <Panel title="Parks and shared spaces">
            {data.facilities.length ? (
              <Table headers={['Facility', 'Kind', 'Hours', '']}>
                {data.facilities.map((f) => (
                  <tr key={f.id}>
                    <td>{f.name}</td>
                    <td>{f.kind}</td>
                    <td>{f.hours?.open ? f.hours.open + '–' + f.hours.close : '—'}</td>
                    <td>
                      {data.rights.edit && (
                        <button className="bare" onClick={() => setDrawer({ kind: 'task', facility: f })}>
                          Schedule task
                        </button>
                      )}
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove facility"
                        message={'Remove ' + f.name + '? Scheduled tasks for this space will also be removed.'}
                        payload={{ op: 'remove', kind: 'facility', id: f.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No facilities.</Empty>
            )}
          </Panel>
          <Panel title="Scheduled tasks">
            {data.tasks.length ? (
              <Table headers={['Facility', 'Task', 'Date', 'Status', '']}>
                {data.tasks.map((t) => (
                  <tr key={t.id}>
                    <td>{t.facility_name}</td>
                    <td>{t.task}</td>
                    <td>{t.scheduled_on}</td>
                    <td>{t.status}</td>
                    <td>
                      {data.rights.edit && t.status !== 'Completed' && (
                        <button className="bare" onClick={() => setDrawer({ kind: 'inspect', task: t })}>
                          Inspect
                        </button>
                      )}
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove task"
                        message={'Remove “' + t.task + '” on ' + t.facility_name + '?'}
                        payload={{ op: 'remove', kind: 'task', id: t.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No scheduled tasks.</Empty>
            )}
          </Panel>
          {drawer?.kind === 'facility' && (
            <Drawer title="New facility" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) =>
                  save({
                    op: 'facility',
                    name: f.name,
                    kind: f.kind,
                    hours: { open: f.open, close: f.close },
                  })
                }
              >
                <Field label="Name" name="name" placeholder="Central playground" required />
                <Choice label="Kind" name="kind" defaultValue="Playground" options={FACILITY_KINDS} />
                <Field label="Opens" name="open" type="time" defaultValue="08:00" required={false} />
                <Field label="Closes" name="close" type="time" defaultValue="20:00" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'task' && (
            <Drawer title={'Task · ' + drawer.facility.name} busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Schedule"
                onSave={(f) =>
                  save({
                    op: 'task',
                    facilityId: drawer.facility.id,
                    task: f.task,
                    date: f.date,
                    assignee: f.assignee || undefined,
                  })
                }
              >
                <Choice label="Task" name="task" defaultValue="Gardening" options={TASKS} />
                <Field label="Date" name="date" type="date" required />
                <Choice
                  label="Assign staff"
                  name="assignee"
                  placeholder="Unassigned"
                  options={(data.staff || []).map((p) => ({ value: p.id, label: p.full_name }))}
                />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'inspect' && (
            <Drawer title="Inspection" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Complete inspection"
                onSave={(f) =>
                  save({
                    op: 'inspect',
                    id: drawer.task.id,
                    notes: f.notes,
                    reportDamage: f.reportDamage === 'on',
                  })
                }
              >
                <Field label="Inspection notes" name="notes" placeholder="Loose railing on the south side" required />
                <label className="field">
                  Finding
                  <select name="reportDamage" defaultValue="">
                    <option value="">No damage ticket</option>
                    <option value="on">Open a maintenance ticket</option>
                  </select>
                </label>
              </Form>
            </Drawer>
          )}
          <ConfirmRemove drawer={drawer} busy={busy} error={error} close={() => setDrawer(null)} save={save} />
        </div>
      )}
    </Ready>
  )
}
'use client'
import { useCallback, useEffect, useState } from 'react'
import { Drawer, Panel, Table, Empty, Field, Form, Tag } from '../kit'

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
            ? ' If this mentions a missing table, run npm run db:migrate (migration 019).'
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

function Remove({ allow, title, message, payload, open }) {
  if (!allow) return null
  return (
    <button type="button" className="bare" onClick={() => open({ kind: 'remove', title, message, payload })}>
      Remove
    </button>
  )
}

function pkr(n) {
  return 'Rs ' + Number(n || 0).toLocaleString('en-PK')
}

export function Procurement({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useOffice(ctx, 'procurement')
  return (
    <Ready v={v} error={error}>
      {(data) => (
        <div className="stack">
          {error && <p className="error">{error}</p>}
          {data.rights.create && (
            <Toolbar>
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'vendor' })}>
                New vendor
              </button>
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'order' })}>
                New purchase order
              </button>
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'stock' })}>
                New stock item
              </button>
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'move' })}>
                Stock movement
              </button>
            </Toolbar>
          )}
          <Panel title="Vendors">
            {data.vendors.length ? (
              <Table headers={['Vendor', 'Contact', '']}>
                {data.vendors.map((x) => (
                  <tr key={x.id}>
                    <td>
                      {x.name}
                      <small>{x.note}</small>
                    </td>
                    <td>{x.contact || '—'}</td>
                    <td>
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove vendor"
                        message={'Remove ' + x.name + '?'}
                        payload={{ op: 'remove', kind: 'vendor', id: x.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No vendors.</Empty>
            )}
          </Panel>
          <Panel title="Purchase orders">
            {data.orders.length ? (
              <Table headers={['Order', 'Vendor', 'Amount', 'Status', '']}>
                {data.orders.map((o) => (
                  <tr key={o.id}>
                    <td>{o.title}</td>
                    <td>{o.vendor_name}</td>
                    <td>{pkr(o.amount_pkr)}</td>
                    <td>
                      <Tag>{o.status}</Tag>
                    </td>
                    <td>
                      {data.rights.edit && o.status === 'Draft' && (
                        <button className="bare" type="button" onClick={() => save({ op: 'submit', id: o.id })}>
                          Submit
                        </button>
                      )}
                      {data.rights.approve && o.status === 'Submitted' && (
                        <>
                          <button
                            className="bare"
                            type="button"
                            onClick={() => save({ op: 'decide', id: o.id, status: 'Approved' })}
                          >
                            Approve
                          </button>
                          <button
                            className="bare"
                            type="button"
                            onClick={() => save({ op: 'decide', id: o.id, status: 'Rejected' })}
                          >
                            Reject
                          </button>
                        </>
                      )}
                      <Remove
                        allow={data.rights.delete && o.status === 'Draft'}
                        open={setDrawer}
                        title="Remove order"
                        message={'Remove ' + o.title + '?'}
                        payload={{ op: 'remove', kind: 'order', id: o.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No purchase orders. Tenders and quotations are not part of this module.</Empty>
            )}
          </Panel>
          <Panel title="Inventory">
            {data.stock.length ? (
              <Table headers={['Item', 'Unit', 'On hand', '']}>
                {data.stock.map((i) => (
                  <tr key={i.id}>
                    <td>{i.name}</td>
                    <td>{i.unit}</td>
                    <td>{i.quantity}</td>
                    <td>
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove item"
                        message={'Remove ' + i.name + '?'}
                        payload={{ op: 'remove', kind: 'stock', id: i.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No stock items.</Empty>
            )}
          </Panel>
          <Panel title="Movements">
            {data.moves.length ? (
              <Table headers={['Item', 'Direction', 'Qty', 'Note']}>
                {data.moves.map((m) => (
                  <tr key={m.id}>
                    <td>{m.item_name}</td>
                    <td>{m.direction}</td>
                    <td>{m.quantity}</td>
                    <td>{m.note || '—'}</td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No movements.</Empty>
            )}
          </Panel>
          {drawer?.kind === 'vendor' && (
            <Drawer title="Vendor" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) => save({ op: 'vendor', name: f.name, contact: f.contact, note: f.note })}
              >
                <Field label="Name" name="name" placeholder="Hardware store" required />
                <Field label="Contact" name="contact" required={false} />
                <Field label="Note" name="note" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'order' && (
            <Drawer title="Purchase order" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save draft"
                onSave={(f) => save({ op: 'order', vendorId: f.vendorId, title: f.title, amount: Number(f.amount) })}
              >
                <Choice
                  label="Vendor"
                  name="vendorId"
                  required
                  placeholder="Choose vendor"
                  options={data.vendors.map((x) => ({ value: x.id, label: x.name }))}
                />
                <Field label="Title" name="title" placeholder="Pipe fittings" required />
                <Field label="Amount (PKR)" name="amount" type="number" required />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'stock' && (
            <Drawer title="Stock item" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) => save({ op: 'stock', name: f.name, unit: f.unit })}
              >
                <Field label="Name" name="name" placeholder="GI pipe" required />
                <Field label="Unit" name="unit" defaultValue="unit" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'move' && (
            <Drawer title="Stock movement" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) =>
                  save({
                    op: 'move',
                    itemId: f.itemId,
                    direction: f.direction,
                    quantity: Number(f.quantity),
                    poId: f.poId || undefined,
                    note: f.note,
                  })
                }
              >
                <Choice
                  label="Item"
                  name="itemId"
                  required
                  placeholder="Choose item"
                  options={data.stock.map((x) => ({ value: x.id, label: x.name }))}
                />
                <Choice label="Direction" name="direction" defaultValue="In" options={['In', 'Out']} />
                <Field label="Quantity" name="quantity" type="number" required />
                <Choice
                  label="Purchase order"
                  name="poId"
                  placeholder="None"
                  options={data.orders.map((x) => ({ value: x.id, label: x.title }))}
                />
                <Field label="Note" name="note" required={false} />
              </Form>
            </Drawer>
          )}
          <ConfirmRemove drawer={drawer} busy={busy} error={error} close={() => setDrawer(null)} save={save} />
        </div>
      )}
    </Ready>
  )
}

function ofProject(list, id) {
  return (list || []).filter((r) => r.project_id === id)
}

export function Projects({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useOffice(ctx, 'projects')
  const [openId, setOpen] = useState('')
  return (
    <Ready v={v} error={error}>
      {(data) => {
        const project = data.projects.find((p) => p.id === (drawer?.project?.id || openId)) || data.projects[0]
        return (
          <div className="stack">
            {error && <p className="error">{error}</p>}
            {data.rights.create && (
              <Toolbar>
                <button className="btn" type="button" onClick={() => setDrawer({ kind: 'project' })}>
                  New project
                </button>
              </Toolbar>
            )}
            <Panel title="Projects">
              {data.projects.length ? (
                <Table headers={['Project', 'Budget', 'Status', '']}>
                  {data.projects.map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{pkr(p.budget_pkr)}</td>
                      <td>
                        <Tag>{p.status}</Tag>
                      </td>
                      <td>
                        <button className="bare" type="button" onClick={() => setOpen(p.id)}>
                          Open
                        </button>
                        {data.rights.approve && p.status === 'Open' && (
                          <button className="bare" type="button" onClick={() => save({ op: 'complete', id: p.id })}>
                            Mark complete
                          </button>
                        )}
                        <Remove
                          allow={data.rights.delete}
                          open={setDrawer}
                          title="Remove project"
                          message={'Remove ' + p.name + ' and its records?'}
                          payload={{ op: 'remove', kind: 'project', id: p.id }}
                        />
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty>No projects.</Empty>
              )}
            </Panel>
            {project && (
              <>
                <Panel title={project.name}>
                  <Toolbar>
                    {data.rights.create && (
                      <>
                        <button className="btn" type="button" onClick={() => setDrawer({ kind: 'contractor', project })}>
                          Contractor
                        </button>
                        <button className="btn" type="button" onClick={() => setDrawer({ kind: 'boq', project })}>
                          BOQ line
                        </button>
                        <button className="btn" type="button" onClick={() => setDrawer({ kind: 'milestone', project })}>
                          Milestone
                        </button>
                        <button className="btn" type="button" onClick={() => setDrawer({ kind: 'photo', project })}>
                          Progress photo
                        </button>
                        <button className="btn" type="button" onClick={() => setDrawer({ kind: 'inspect', project })}>
                          Inspection
                        </button>
                        <button className="btn" type="button" onClick={() => setDrawer({ kind: 'measure', project })}>
                          Measurement
                        </button>
                        <button className="btn" type="button" onClick={() => setDrawer({ kind: 'bill', project })}>
                          Contractor bill
                        </button>
                      </>
                    )}
                    {data.rights.approve && (
                      <button className="btn" type="button" onClick={() => setDrawer({ kind: 'certificate', project })}>
                        Completion certificate
                      </button>
                    )}
                  </Toolbar>
                  <p className="meta">
                    A completion certificate here does not mark a house complete in the property registry.
                  </p>
                </Panel>
                <Panel title="Contractors">
                  {ofProject(data.contractors, project.id).length ? (
                    <Table headers={['Name']}>
                      {ofProject(data.contractors, project.id).map((c) => (
                        <tr key={c.id}>
                          <td>{c.name}</td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty>No contractors.</Empty>
                  )}
                </Panel>
                <Panel title="Bill of quantities">
                  {ofProject(data.boq, project.id).length ? (
                    <Table headers={['Description', 'Qty', 'Rate', 'Amount']}>
                      {ofProject(data.boq, project.id).map((x) => (
                        <tr key={x.id}>
                          <td>{x.description}</td>
                          <td>{x.qty}</td>
                          <td>{pkr(x.rate_pkr)}</td>
                          <td>{pkr(x.amount_pkr)}</td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty>No BOQ lines.</Empty>
                  )}
                </Panel>
                <Panel title="Milestones">
                  {ofProject(data.milestones, project.id).length ? (
                    <Table headers={['Milestone', 'Due', 'Status', '']}>
                      {ofProject(data.milestones, project.id).map((m) => (
                        <tr key={m.id}>
                          <td>{m.name}</td>
                          <td>{m.due_on || '—'}</td>
                          <td>{m.status}</td>
                          <td>
                            {data.rights.edit && m.status !== 'Done' && (
                              <button className="bare" type="button" onClick={() => save({ op: 'milestoneDone', id: m.id })}>
                                Done
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty>No milestones.</Empty>
                  )}
                </Panel>
                <Panel title="Progress photographs">
                  {ofProject(data.photos, project.id).length ? (
                    <Table headers={['Label', 'Note']}>
                      {ofProject(data.photos, project.id).map((x) => (
                        <tr key={x.id}>
                          <td>{x.label}</td>
                          <td>{x.note || '—'}</td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty>No photographs recorded.</Empty>
                  )}
                </Panel>
                <Panel title="Inspections">
                  {ofProject(data.inspections, project.id).length ? (
                    <Table headers={['Date', 'Findings']}>
                      {ofProject(data.inspections, project.id).map((x) => (
                        <tr key={x.id}>
                          <td>{x.inspected_on}</td>
                          <td>{x.findings}</td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty>No inspections.</Empty>
                  )}
                </Panel>
                <Panel title="Measurement book">
                  {ofProject(data.measures, project.id).length ? (
                    <Table headers={['Date', 'Description', 'Quantity']}>
                      {ofProject(data.measures, project.id).map((x) => (
                        <tr key={x.id}>
                          <td>{x.recorded_on}</td>
                          <td>{x.description}</td>
                          <td>{x.quantity}</td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty>No measurements.</Empty>
                  )}
                </Panel>
                <Panel title="Contractor bills">
                  {ofProject(data.bills, project.id).length ? (
                    <Table headers={['Contractor', 'Billed', 'Retention', 'Payable']}>
                      {ofProject(data.bills, project.id).map((x) => (
                        <tr key={x.id}>
                          <td>{x.contractor_name || '—'}</td>
                          <td>{pkr(x.amount_pkr)}</td>
                          <td>{pkr(x.retention_pkr)}</td>
                          <td>{pkr(x.payable_pkr)}</td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty>No contractor bills. Module 33 does not bill contractors.</Empty>
                  )}
                </Panel>
                <Panel title="Completion certificates">
                  {ofProject(data.certificates, project.id).length ? (
                    <Table headers={['Issued', 'Note']}>
                      {ofProject(data.certificates, project.id).map((x) => (
                        <tr key={x.id}>
                          <td>{x.issued_on}</td>
                          <td>{x.note || '—'}</td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty>No certificates.</Empty>
                  )}
                </Panel>
              </>
            )}
            {drawer?.kind === 'project' && (
              <Drawer title="New project" busy={busy} close={() => setDrawer(null)} problem={error}>
                <Form
                  busy={busy}
                  cancel={() => setDrawer(null)}
                  label="Save"
                  onSave={(f) => save({ op: 'project', name: f.name, budget: Number(f.budget || 0) })}
                >
                  <Field label="Name" name="name" placeholder="Block C road overlay" required />
                  <Field label="Budget (PKR)" name="budget" type="number" required={false} />
                </Form>
              </Drawer>
            )}
            {drawer?.kind === 'contractor' && (
              <Drawer title="Contractor" busy={busy} close={() => setDrawer(null)} problem={error}>
                <Form
                  busy={busy}
                  cancel={() => setDrawer(null)}
                  label="Save"
                  onSave={(f) => save({ op: 'contractor', projectId: drawer.project.id, name: f.name })}
                >
                  <Field label="Name" name="name" required />
                </Form>
              </Drawer>
            )}
            {drawer?.kind === 'boq' && (
              <Drawer title="BOQ line" busy={busy} close={() => setDrawer(null)} problem={error}>
                <Form
                  busy={busy}
                  cancel={() => setDrawer(null)}
                  label="Save"
                  onSave={(f) =>
                    save({
                      op: 'boq',
                      projectId: drawer.project.id,
                      description: f.description,
                      qty: Number(f.qty),
                      rate: Number(f.rate),
                    })
                  }
                >
                  <Field label="Description" name="description" required />
                  <Field label="Quantity" name="qty" type="number" required />
                  <Field label="Rate (PKR)" name="rate" type="number" required />
                </Form>
              </Drawer>
            )}
            {drawer?.kind === 'milestone' && (
              <Drawer title="Milestone" busy={busy} close={() => setDrawer(null)} problem={error}>
                <Form
                  busy={busy}
                  cancel={() => setDrawer(null)}
                  label="Save"
                  onSave={(f) => save({ op: 'milestone', projectId: drawer.project.id, name: f.name, dueOn: f.dueOn })}
                >
                  <Field label="Name" name="name" required />
                  <Field label="Due on" name="dueOn" type="date" required={false} />
                </Form>
              </Drawer>
            )}
            {drawer?.kind === 'photo' && (
              <Drawer title="Progress photograph" busy={busy} close={() => setDrawer(null)} problem={error}>
                <Form
                  busy={busy}
                  cancel={() => setDrawer(null)}
                  label="Save"
                  onSave={(f) => save({ op: 'photo', projectId: drawer.project.id, label: f.label, note: f.note })}
                >
                  <Field label="Label" name="label" placeholder="Chainage 0+200" required />
                  <Field label="Note" name="note" required={false} />
                </Form>
              </Drawer>
            )}
            {drawer?.kind === 'inspect' && (
              <Drawer title="Inspection" busy={busy} close={() => setDrawer(null)} problem={error}>
                <Form
                  busy={busy}
                  cancel={() => setDrawer(null)}
                  label="Save"
                  onSave={(f) => save({ op: 'inspect', projectId: drawer.project.id, date: f.date, findings: f.findings })}
                >
                  <Field label="Date" name="date" type="date" required />
                  <Field label="Findings" name="findings" required />
                </Form>
              </Drawer>
            )}
            {drawer?.kind === 'measure' && (
              <Drawer title="Measurement book" busy={busy} close={() => setDrawer(null)} problem={error}>
                <Form
                  busy={busy}
                  cancel={() => setDrawer(null)}
                  label="Save"
                  onSave={(f) =>
                    save({
                      op: 'measure',
                      projectId: drawer.project.id,
                      date: f.date,
                      description: f.description,
                      quantity: Number(f.quantity),
                    })
                  }
                >
                  <Field label="Date" name="date" type="date" required />
                  <Field label="Description" name="description" required />
                  <Field label="Quantity" name="quantity" type="number" required />
                </Form>
              </Drawer>
            )}
            {drawer?.kind === 'bill' && (
              <Drawer title="Contractor bill" busy={busy} close={() => setDrawer(null)} problem={error}>
                <Form
                  busy={busy}
                  cancel={() => setDrawer(null)}
                  label="Save"
                  onSave={(f) =>
                    save({
                      op: 'bill',
                      projectId: drawer.project.id,
                      contractorId: f.contractorId || undefined,
                      amount: Number(f.amount),
                      retention: Number(f.retention || 0),
                      date: f.date,
                    })
                  }
                >
                  <Choice
                    label="Contractor"
                    name="contractorId"
                    placeholder="Unassigned"
                    options={ofProject(data.contractors, drawer.project.id).map((c) => ({
                      value: c.id,
                      label: c.name,
                    }))}
                  />
                  <Field label="Amount (PKR)" name="amount" type="number" required />
                  <Field label="Retention (PKR)" name="retention" type="number" defaultValue="0" required={false} />
                  <Field label="Billed on" name="date" type="date" required />
                </Form>
              </Drawer>
            )}
            {drawer?.kind === 'certificate' && (
              <Drawer title="Completion certificate" busy={busy} close={() => setDrawer(null)} problem={error}>
                <Form
                  busy={busy}
                  cancel={() => setDrawer(null)}
                  label="Issue"
                  onSave={(f) => save({ op: 'certificate', projectId: drawer.project.id, date: f.date, note: f.note })}
                >
                  <Field label="Issued on" name="date" type="date" required />
                  <Field label="Note" name="note" required={false} />
                </Form>
              </Drawer>
            )}
            <ConfirmRemove drawer={drawer} busy={busy} error={error} close={() => setDrawer(null)} save={save} />
          </div>
        )
      }}
    </Ready>
  )
}

export function Fleet({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useOffice(ctx, 'fleet')
  return (
    <Ready v={v} error={error}>
      {(data) => (
        <div className="stack">
          {error && <p className="error">{error}</p>}
          {data.rights.create && (
            <Toolbar>
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'unit' })}>
                New unit
              </button>
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'assign' })}>
                Assign
              </button>
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'fuel' })}>
                Fuel
              </button>
              <button className="btn" type="button" onClick={() => setDrawer({ kind: 'service' })}>
                Maintenance
              </button>
            </Toolbar>
          )}
          <Panel title="Society vehicles and machinery">
            {data.units.length ? (
              <Table headers={['Unit', 'Kind', 'Registration', 'Status', '']}>
                {data.units.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.kind}</td>
                    <td>{u.registration || '—'}</td>
                    <td>
                      <Tag>{u.status}</Tag>
                    </td>
                    <td>
                      {data.rights.edit && u.status === 'Active' && (
                        <button className="bare" type="button" onClick={() => save({ op: 'retire', id: u.id })}>
                          Retire
                        </button>
                      )}
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove unit"
                        message={'Remove ' + u.name + '? History is removed with the unit.'}
                        payload={{ op: 'remove', kind: 'unit', id: u.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No fleet units. Resident vehicles stay in Vehicles & parking.</Empty>
            )}
          </Panel>
          <Panel title="Assignments">
            {data.assignments.length ? (
              <Table headers={['Unit', 'Crew / staff', 'Route', 'From']}>
                {data.assignments.map((a) => (
                  <tr key={a.id}>
                    <td>{a.unit_name}</td>
                    <td>{a.full_name || a.crew || '—'}</td>
                    <td>{a.route_name || '—'}</td>
                    <td>{a.starts}</td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No assignments.</Empty>
            )}
          </Panel>
          <Panel title="Fuel">
            {data.fuel.length ? (
              <Table headers={['Unit', 'Date', 'Litres', 'PKR']}>
                {data.fuel.map((f) => (
                  <tr key={f.id}>
                    <td>{f.unit_name}</td>
                    <td>{f.filled_on}</td>
                    <td>{f.litres}</td>
                    <td>{pkr(f.amount_pkr)}</td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No fuel records.</Empty>
            )}
          </Panel>
          <Panel title="Maintenance">
            {data.maintenance.length ? (
              <Table headers={['Unit', 'Date', 'Note', 'PKR']}>
                {data.maintenance.map((m) => (
                  <tr key={m.id}>
                    <td>{m.unit_name}</td>
                    <td>{m.serviced_on}</td>
                    <td>{m.note}</td>
                    <td>{pkr(m.amount_pkr)}</td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No maintenance records.</Empty>
            )}
          </Panel>
          {drawer?.kind === 'unit' && (
            <Drawer title="Fleet unit" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) => save({ op: 'unit', kind: f.kind, name: f.name, registration: f.registration })}
              >
                <Choice label="Kind" name="kind" defaultValue="Vehicle" options={data.options.kinds} />
                <Field label="Name" name="name" placeholder="Truck 3" required />
                <Field label="Registration" name="registration" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'assign' && (
            <Drawer title="Assignment" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Assign"
                onSave={(f) =>
                  save({
                    op: 'assign',
                    unitId: f.unitId,
                    person: f.person || undefined,
                    crew: f.crew,
                    routeId: f.routeId || undefined,
                    starts: f.starts,
                    ends: f.ends || undefined,
                  })
                }
              >
                <Choice
                  label="Unit"
                  name="unitId"
                  required
                  placeholder="Choose unit"
                  options={data.units.filter((u) => u.status === 'Active').map((u) => ({ value: u.id, label: u.name }))}
                />
                <Choice
                  label="Staff"
                  name="person"
                  placeholder="None"
                  options={(data.people || []).map((p) => ({ value: p.id, label: p.full_name }))}
                />
                <Field label="Crew" name="crew" placeholder="Sanitation crew A" required={false} />
                <Choice
                  label="Sanitation route"
                  name="routeId"
                  placeholder="None"
                  options={(data.routes || []).map((r) => ({ value: r.id, label: r.name }))}
                />
                <Field label="Starts" name="starts" type="date" required />
                <Field label="Ends" name="ends" type="date" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'fuel' && (
            <Drawer title="Fuel" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) =>
                  save({
                    op: 'fuel',
                    unitId: f.unitId,
                    date: f.date,
                    litres: Number(f.litres),
                    amount: Number(f.amount || 0),
                  })
                }
              >
                <Choice
                  label="Unit"
                  name="unitId"
                  required
                  placeholder="Choose unit"
                  options={data.units.filter((u) => u.status === 'Active').map((u) => ({ value: u.id, label: u.name }))}
                />
                <Field label="Date" name="date" type="date" required />
                <Field label="Litres" name="litres" type="number" required />
                <Field label="Amount (PKR)" name="amount" type="number" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'service' && (
            <Drawer title="Maintenance" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) =>
                  save({
                    op: 'service',
                    unitId: f.unitId,
                    date: f.date,
                    note: f.note,
                    amount: Number(f.amount || 0),
                  })
                }
              >
                <Choice
                  label="Unit"
                  name="unitId"
                  required
                  placeholder="Choose unit"
                  options={data.units.filter((u) => u.status === 'Active').map((u) => ({ value: u.id, label: u.name }))}
                />
                <Field label="Date" name="date" type="date" required />
                <Field label="Note" name="note" required />
                <Field label="Amount (PKR)" name="amount" type="number" required={false} />
              </Form>
            </Drawer>
          )}
          <ConfirmRemove drawer={drawer} busy={busy} error={error} close={() => setDrawer(null)} save={save} />
        </div>
      )}
    </Ready>
  )
}

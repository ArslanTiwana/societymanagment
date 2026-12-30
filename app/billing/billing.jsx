'use client'
import { useCallback, useEffect, useState } from 'react'
import { Drawer, Panel, Table, Empty, Field, Form } from '../kit'

function Office({ slug, staff }) {
  const path = '/api/v1/billing/' + slug + '/' + (staff ? 'staff' : 'office')
  const api = useCallback(
    async (body) => {
      const r = await fetch(path, {
        method: body ? 'POST' : 'GET',
        cache: 'no-store',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await r.json().catch(() => null)
      if (!r.ok || !data) throw Error(data?.error || 'Unable to load billing.')
      return data
    },
    [path],
  )
  const [v, setV] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [drawer, setDrawer] = useState(null)
  useEffect(() => {
    api().then(setV).catch((e) => setError(e.message))
  }, [api])
  async function save(op, payload) {
    setBusy(true)
    setError('')
    try {
      setV(await api({ op, version: v.version, ...payload }))
      setDrawer(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (!v) return error ? <Empty>{error}</Empty> : <Empty>Loading billing…</Empty>
  const { rights, rates, runs, bills, classes, waivers } = v
  return (
    <div className="stack">
      <div className="row wrap">
        {rights.rateCreate && (
          <button className="btn" onClick={() => setDrawer({ kind: 'rate' })}>
            New rate
          </button>
        )}
        {rights.run && (
          <button className="btn dark" disabled={busy} onClick={() => save('generate', {})}>
            Run billing
          </button>
        )}
      </div>
      <Panel title="Active rates">
        {rates.length ? (
          <Table headers={['Rate', 'Effective from']}>
            {rates.map((r) => (
              <tr key={r.id}>
                <td>
                  <b>{r.name}</b>
                  <small>
                    {r.schedule} · Rs {r.amount.toLocaleString('en-PK')}
                    {r.utility ? ' · Utility' : ''}
                  </small>
                </td>
                <td>{r.effective_from}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No billing rates yet.</Empty>
        )}
      </Panel>
      <Panel title="Recent runs">
        {runs.length ? (
          <Table headers={['Period', 'Type', 'Run by']}>
            {runs.map((r) => (
              <tr key={r.id}>
                <td>{r.period}</td>
                <td>{r.utility_only ? 'Utilities' : 'Charges'}</td>
                <td>{r.actor}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No billing runs yet.</Empty>
        )}
      </Panel>
      {rights.recovery && (
        <Panel title="Penalty waivers" action={rights.recoveryEdit && <button className="bare" onClick={() => save('latePenalties', {})}>Apply late penalties</button>}>
          {waivers.length ? (
            <Table headers={['Property', 'Amount', 'Status', '']}>
              {waivers.map((w) => (
                <tr key={w.id}>
                  <td>{w.address}</td>
                  <td>Rs {w.amount}</td>
                  <td>{w.status}</td>
                  <td>
                    {w.status === 'Pending' && rights.waiverApprove && (
                      <button className="bare" onClick={() => save('decideWaiver', { id: w.id, decision: 'Approve' })}>
                        Approve
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No waiver requests.</Empty>
          )}
        </Panel>
      )}
      <Panel title="Bills register">
        {bills.length ? (
          <Table headers={['Property', 'Bill', 'Outstanding']}>
            {bills.slice(0, 40).map((b) => (
              <tr key={b.id}>
                <td>{b.address}</td>
                <td>{b.title}</td>
                <td>Rs {(b.charge - b.paid).toLocaleString('en-PK')}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No bills yet.</Empty>
        )}
      </Panel>
      {drawer?.kind === 'rate' && (
        <Drawer title="New billing rate" busy={busy} close={() => setDrawer(null)} problem={error}>
          <Form
            busy={busy}
            cancel={() => setDrawer(null)}
            label="Save rate"
            onSave={(f) =>
              save('rate', {
                name: f.name,
                schedule: f.schedule,
                amount: Number(f.amount),
                dueDays: Number(f.dueDays),
                effectiveFrom: f.effectiveFrom,
                utility: f.utility === 'on',
                criteria: { occupancy: f.occupancy || 'any', classes: f.class ? [f.class] : [] },
              })
            }
          >
            <Field label="Name" name="name" required />
            <label className="field">
              Schedule
              <select name="schedule" defaultValue="Monthly">
                <option value="Monthly">Monthly</option>
                <option value="OneTime">One-time</option>
              </select>
            </label>
            <Field label="Amount (PKR)" name="amount" type="number" required />
            <Field label="Due days after issue" name="dueDays" type="number" defaultValue="14" />
            <Field label="Effective from" name="effectiveFrom" type="date" required />
            <label className="field">
              Occupancy
              <select name="occupancy" defaultValue="any">
                <option value="any">Any</option>
                <option value="occupied">Occupied only</option>
                <option value="vacant">Vacant only</option>
              </select>
            </label>
            {classes?.length > 0 && (
              <label className="field">
                Property class
                <select name="class">
                  <option value="">Any</option>
                  {classes.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {rights.utility && (
              <label className="choice">
                <input type="checkbox" name="utility" /> Society utility (Module 22)
              </label>
            )}
          </Form>
        </Drawer>
      )}
    </div>
  )
}
export function Billing({ ctx }) {
  const { society, actor } = ctx.data
  return <Office slug={society.slug} staff={!actor.super && !!actor.kind} />
}
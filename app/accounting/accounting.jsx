'use client'
import { useCallback, useEffect, useState } from 'react'
import { Panel, Table, Empty, Drawer, Field, Form } from '../kit'

export function Accounting({ ctx }) {
  const { society, actor } = ctx.data
  const slug = society.slug
  const staff = !actor.super && !!actor.kind
  const path = '/api/v1/accounting/' + slug + '/' + (staff ? 'staff' : 'office')
  const api = useCallback(
    async (body) => {
      const r = await fetch(path, {
        method: body ? 'POST' : 'GET',
        cache: 'no-store',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await r.json().catch(() => null)
      if (!r.ok || !data) throw Error(data?.error || 'Unable to load accounting.')
      return data
    },
    [path],
  )
  const [v, setV] = useState(null),
    [drawer, setDrawer] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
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
  if (!v) return error ? <Empty>{error}</Empty> : <Empty>Loading accounting…</Empty>
  return (
    <div className="stack">
      <Panel
        title="Chart of accounts (D267)"
        action={
          v.rights.fiscal && (
            <button className="bare" onClick={() => setDrawer({ kind: 'year' })}>
              Add financial year
            </button>
          )
        }
      >
        <Table headers={['Code', 'Name', 'Type']}>
          {v.accounts.map((a) => (
            <tr key={a.id}>
              <td>{a.code}</td>
              <td>{a.name}</td>
              <td>{a.kind}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel title="Financial years">
        <Table headers={['Year', 'Dates', 'Status']}>
          {v.years.map((y) => (
            <tr key={y.id}>
              <td>{y.label}</td>
              <td>
                {y.starts_on} – {y.ends_on}
              </td>
              <td>{y.closed_at ? 'Closed' : 'Open'}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel
        title="Posted vouchers"
        action={v.rights.post && <button className="bare" onClick={() => setDrawer({ kind: 'voucher' })}>Post voucher</button>}
      >
        {v.vouchers.length ? (
          <Table headers={['Number', 'Date', 'Narration']}>
            {v.vouchers.map((row) => (
              <tr key={row.id}>
                <td>{row.number}</td>
                <td>{row.voucher_date}</td>
                <td>{row.narration}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No posted vouchers.</Empty>
        )}
      </Panel>
      {v.rights.budget && (
        <Panel title="Budgets (D268)">
          <Table headers={['Budget', 'Year', 'Amount']}>
            {v.budgets.map((b) => (
              <tr key={b.id}>
                <td>{b.name}</td>
                <td>{b.year_label}</td>
                <td>
                  Rs {(b.amount || 0).toLocaleString('en-PK')} · remaining Rs{' '}
                  {Math.max(0, (b.amount || 0) - (b.spent || 0)).toLocaleString('en-PK')}
                </td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
      {drawer?.kind === 'year' && (
        <Drawer title="Financial year" busy={busy} close={() => setDrawer(null)} problem={error}>
          <Form
            busy={busy}
            cancel={() => setDrawer(null)}
            label="Save year"
            onSave={(f) => save('fiscalYear', { label: f.label, startsOn: f.starts, endsOn: f.ends })}
          >
            <Field label="Label" name="label" required />
            <Field label="Starts" name="starts" type="date" required />
            <Field label="Ends" name="ends" type="date" required />
          </Form>
        </Drawer>
      )}
      {drawer?.kind === 'voucher' && (
        <Drawer title="Balanced voucher" busy={busy} close={() => setDrawer(null)} problem={error}>
          <Form
            busy={busy}
            cancel={() => setDrawer(null)}
            label="Post voucher"
            onSave={(f) => {
              const cash = v.accounts.find((a) => a.code === '1000')
              const income = v.accounts.find((a) => a.code === '4000')
              save('voucher', {
                number: f.number,
                date: f.date,
                narration: f.narration,
                lines: [
                  { account: cash?.id, debit: Number(f.amount), credit: 0 },
                  { account: income?.id, debit: 0, credit: Number(f.amount) },
                ],
              })
            }}
          >
            <Field label="Voucher number" name="number" required />
            <Field label="Date" name="date" type="date" required />
            <Field label="Narration" name="narration" required />
            <Field label="Amount (PKR)" name="amount" type="number" required />
          </Form>
        </Drawer>
      )}
    </div>
  )
}
'use client'
import { useCallback, useEffect, useState } from 'react'
import { Panel, Table, Empty, Drawer, Field } from '../kit'

export function Collections({ ctx }) {
  const { society, actor } = ctx.data
  const slug = society.slug
  const staff = !actor.super && !!actor.kind
  const path = '/api/v1/collections/' + slug + '/' + (staff ? 'staff' : 'office')
  const api = useCallback(
    async (body) => {
      const r = await fetch(path, {
        method: body ? 'POST' : 'GET',
        cache: 'no-store',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await r.json().catch(() => null)
      if (!r.ok || !data) throw Error(data?.error || 'Unable to load collections.')
      return data
    },
    [path],
  )
  const [v, setV] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    api().then(setV).catch((e) => setError(e.message))
  }, [api])
  async function act(op, payload) {
    setBusy(true)
    try {
      setV(await api({ op, version: v.version, ...payload }))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (!v) return error ? <Empty>{error}</Empty> : <Empty>Loading collections…</Empty>
  const pending = v.payments.filter((p) => p.status === 'Pending')
  return (
    <div className="stack">
      <Panel title="Pending verification (D222)">
        {pending.length ? (
          <Table headers={['Bill', 'Amount', 'Channel', 'Paid on', '']}>
            {pending.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.address} · {p.title}
                </td>
                <td>Rs {p.amount.toLocaleString('en-PK')}</td>
                <td>{p.channel}</td>
                <td>{p.paid_on}</td>
                <td>
                  {v.rights.approve && (
                    <button className="btn dark" disabled={busy} onClick={() => act('verify', { id: p.id, decision: 'Approve' })}>
                      Verify
                    </button>
                  )}
                  {v.rights.reject && (
                    <button className="bare" disabled={busy} onClick={() => act('verify', { id: p.id, decision: 'Reject' })}>
                      Reject
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No payments awaiting verification.</Empty>
        )}
      </Panel>
      <Panel title="All payments">
        {v.payments.length ? (
          <Table headers={['Reference', 'Status', 'Amount', 'Paid on']}>
            {v.payments.slice(0, 50).map((p) => (
              <tr key={p.id}>
                <td>{p.reference}</td>
                <td>{p.status}</td>
                <td>Rs {p.amount}</td>
                <td>{p.paid_on}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No payment records yet.</Empty>
        )}
      </Panel>
    </div>
  )
}
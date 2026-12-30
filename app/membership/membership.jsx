'use client'

import { useState, useEffect, useCallback } from 'react'
import { Drawer } from '../kit'
import { Directory } from './directory'
import { MemberDetail, Holding } from './details'
import { Application, Decision, Nominees, Primary } from './forms'

function prepare(response) {
  // The list and exports must only receive an already masked, recognized document.
  const members = response.members.map((m) => {
    const recognized = ['CNIC', 'NICOP', 'Passport', 'Registration'].includes(m.idType)
    const masked = recognized && /^•••• [A-Z0-9]{2,4}$/.test(m.masked) ? m.masked : ''
    return { ...m, masked, holdings: [] }
  })
  const people = new Map(members.map((m) => [m.id, m]))
  for (const p of response.properties)
    if (!p.retired)
      for (const id of Object.keys(p.shares)) {
        people.get(id)?.holdings.push(p)
      }
  return {
    ...response,
    members,
    people,
    approved: members.filter((m) => m.status === 'Approved'),
    applications: members.filter((m) => m.status !== 'Approved'),
    propertyIndex: new Map(response.properties.map((p) => [p.id, p])),
  }
}
const details = (m, notice = '') => ({
  name: m.status === 'Approved' ? 'Member details' : 'Application details',
  m,
  notice,
})

function Content({ ctx }) {
  const { name, m, property, data } = ctx.modal
  switch (name) {
    case 'Member details':
    case 'Application details':
      return <MemberDetail m={m} ctx={ctx} />
    case 'Holding details':
      return <Holding p={property} ctx={ctx} />
    case 'New application':
    case 'Edit member':
    case 'Edit application':
    case 'Check identity':
      return <Application m={m} data={data} ctx={ctx} lookup={name === 'Check identity'} />
    case 'Approve membership':
    case 'Reject application':
      return <Decision m={m} ctx={ctx} approve={name === 'Approve membership'} />
    case 'Manage nominees':
      return <Nominees m={m} data={data} ctx={ctx} property={property} />
    case 'Change primary owner':
      return <Primary ctx={ctx} m={m} property={property} />
  }
}

function MembershipPage({ slug, name, staff, filter, refresh }) {
  const path = '/api/v1/membership/' + slug + '/' + (staff ? 'staff' : 'office')
  const api = useCallback(
    async (b, signal, item) => {
      const response = await fetch(path + (item ? '?item=' + encodeURIComponent(item) : ''), {
        method: b ? 'POST' : 'GET',
        cache: 'no-store',
        headers: b ? { 'Content-Type': 'application/json' } : {},
        body: b ? JSON.stringify(b) : undefined,
        signal,
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data)
        throw Error(data?.error || 'Could not reach the membership register. Please try again.')
      return data
    },
    [path],
  )
  const [v, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [modal, dialog] = useState(null)
  useEffect(() => {
    const ctrl = new AbortController()
    api(null, ctrl.signal)
      .then((response) => {
        if (ctrl.signal.aborted) return
        const next = prepare(response)
        set(next)
        if (filter === 'new' && next.rights.create) dialog({ name: 'New application' })
        else if (next.people.has(filter)) dialog(details(next.people.get(filter)))
        else if (next.propertyIndex.has(filter))
          dialog({ name: 'Holding details', property: next.propertyIndex.get(filter) })
        else if (filter && !['applications', 'pending', 'ownership'].includes(filter))
          fail('This record is unavailable in the current society.')
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(e.message)
      })
    return () => ctrl.abort()
  }, [api, filter])
  function open(name, info = {}) {
    fail('')
    dialog({ name, ...info })
  }
  function view(m) {
    if (!m) {
      fail('The membership list changed. Refresh this page to see the new record.')
      return
    }
    fail('')
    dialog(details(m))
  }
  function close() {
    if (busy) return
    dialog(null)
    fail('')
    if (
      filter &&
      location.hash === '#membership/' + filter &&
      !['pending', 'applications', 'ownership'].includes(filter)
    )
      history.replaceState(null, '', location.pathname + location.search + '#membership')
  }
  async function save(b) {
    if (busy) return
    wait(true)
    fail('')
    let committed = false
    try {
      const result = await api({ ...b, version: v.version })
      committed = true
      refresh?.()
      const next = prepare(await api())
      set(next)
      const m = next.people.get(result.id)
      const notice = {
        apply: 'Application submitted for review',
        approve: result.intermediate
          ? 'Review completed. The next approval is pending.'
          : 'Membership approved · ' + m.login,
        reject: 'Application rejected',
        edit: modal.m?.status === 'Rejected' ? 'Application resubmitted' : 'Changes saved',
        primary: 'Primary owner updated',
        nominees: 'Nominees updated',
      }
      dialog(details(m, notice[b.op]))
    } catch (e) {
      if (committed) dialog(null)
      fail(committed ? 'Changes saved. Reload to see the updated register.' : e.message)
    } finally {
      wait(false)
    }
  }
  const ctx = {
    slug,
    name,
    v,
    version: v?.version,
    api,
    open,
    view,
    save,
    fail,
    modal,
    holding: (property) => open('Holding details', { property }),
    account: (id) => (staff ? '#owners/' : '/' + slug + '#accounts/owners/') + id,
    form: { busy, cancel: () => (modal.m ? view(modal.m) : close()) },
  }
  return (
    <>
      {error && !modal && (
        <div className="error" role="alert">
          {error}{' '}
          <button className="bare" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      )}
      {v ? (
        <Directory ctx={ctx} initial={filter} />
      ) : (
        !error && <p role="status">Opening membership register…</p>
      )}
      {modal && (
        <Drawer
          title={modal.name}
          key={modal.name + (modal.m?.id || modal.property?.id || '')}
          close={close}
          problem={error}
          busy={busy}
        >
          <Content ctx={ctx} />
        </Drawer>
      )}
    </>
  )
}

export function Membership({ ctx }) {
  const { society, actor } = ctx.data
  return (
    <MembershipPage
      slug={society.slug}
      staff={!actor.super && !!actor.kind}
      name={society.profile.name}
      filter={ctx.filter}
      refresh={ctx.refresh}
      key={society.slug + '/' + ctx.filter}
    />
  )
}

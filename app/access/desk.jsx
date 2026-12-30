'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Drawer } from '../kit'
import { can } from '../../lib/access/policy.mjs'
import { Registry, PropertyList, Roles, Log, Requests } from './views'
import { Organization, OrgAlerts, WorkQueue } from './organization'
import { Actions } from './actions'

const VIEWS = {
  owners: Registry,
  properties: PropertyList,
  households: Registry,
  employees: Registry,
  roles: Roles,
  departments: Organization,
  work: WorkQueue,
  requests: Requests,
  audit: Log,
}

const TITLES = {
  owners: 'Owners',
  properties: 'Property access',
  households: 'Family & renters',
  employees: 'Employees',
  roles: 'Roles & permissions',
  departments: 'Departments',
  work: 'Work assignments',
  requests: 'Resident requests',
  audit: 'Account log',
}

async function call(path, body) {
  const res = await fetch(path, {
    cache: 'no-store',
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw Error(data?.error || 'Unable to load accounts.')
  return data
}

export function AccessDesk({ ctx, tab }) {
  const slug = ctx.data.society.slug
  const path = '/api/v1/access/' + slug + '/office'
  const [data, set] = useState(null)
  const [error, problem] = useState('')
  const [busy, wait] = useState(false)
  const [drawer, show] = useState(null)
  const [notice, toast] = useState('')
  const [property, pick] = useState('')
  const latest = useRef(null)
  const load = useCallback(async () => {
    const next = await call(path)
    set(next)
    latest.current = next
    return next
  }, [path])
  useEffect(() => {
    let live = true
    load()
      .then(() => live && problem(''))
      .catch((e) => live && problem(e.message))
    return () => {
      live = false
    }
  }, [load])
  useEffect(() => {
    if (!data) return
    const id = ctx.filter
    if (tab === 'owners' && id === 'numbering') {
      show({ op: 'numbers', title: 'Membership numbering', item: {} })
      return
    }
    if (!id) {
      show(null)
      return
    }
    const source =
      tab === 'work'
        ? [...data.work, ...(data.closed || [])]
        : tab === 'requests'
          ? data.payments
          : tab === 'employees'
            ? data.employees
            : tab === 'properties'
              ? data.properties
              : data.members
    const item = source?.find((row) => String(row.id) === id)
    if (!item) return
    const [op, title] =
      tab === 'work'
        ? [data.org ? 'orgCase' : 'task', 'Case #' + id]
        : tab === 'requests'
          ? ['reviewPayment', 'Payment details']
          : tab === 'properties'
            ? ['holding', 'Property access']
            : ['person', item.name]
    show({ op, title, item })
  }, [tab, ctx.filter, data])
  function open(op, title, item = {}) {
    if (!busy) {
      problem('')
      show({ op, title, item })
    }
  }
  function close() {
    if (!busy) {
      problem('')
      show(null)
    }
  }
  async function save(op, args = {}) {
    if (busy) return
    wait(true)
    problem('')
    try {
      const result = await call(path + '/action', { ...args, op, version: data.version })
      if (result.login)
        show({
          op: 'issued',
          title: result.secret ? 'Share credentials privately' : 'Login ID',
          item: result,
        })
      try {
        await load()
      } catch {
        problem('Saved. Refresh this page to see the latest records.')
        return
      } finally {
        if (!result.login) show(null)
      }
      if (!result.login) toast(op === 'email' ? 'Verification email sent' : 'Changes saved')
    } catch (e) {
      problem(e.message)
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => toast(''), 3200)
    return () => clearTimeout(t)
  }, [notice])
  if (error && !data) return <p className="error">{error}</p>
  if (!data) return <p className="lede">Loading accounts…</p>
  const { actor, society, properties } = data
  const office = true
  const enabled = society.modules['02'] === 'Enabled'
  const View = VIEWS[tab]
  if (!View) return null
  const prop = properties.find((p) => p.id === property) || properties[0]
  const desk = {
    refresh: load,
    data,
    actor,
    tab,
    queueId: '',
    queue: () => ctx.go('work'),
    pick,
    filter: ctx.filter,
    property: prop,
    open,
    go: ctx.go,
    save,
    close,
    busy,
    problem,
    path,
    office,
    resident: false,
    owner: false,
    enabled,
    can: (permission) => can(actor, permission),
  }
  return (
    <div className="access-embed">
      {error && !drawer && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {!enabled && (
        <div className="notice">Account management is off. The basic employee register remains available.</div>
      )}
      {data.org && <OrgAlerts ctx={desk} />}
      <View ctx={desk} title={TITLES[tab]} />
      {drawer && (
        <Drawer key={drawer.op} title={drawer.title} close={close} problem={error} busy={busy}>
          <Actions {...drawer} ctx={desk} />
        </Drawer>
      )}
      {notice && (
        <div className="toast row" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}

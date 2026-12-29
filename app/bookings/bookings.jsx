'use client'

import { useState, useEffect, useCallback } from 'react'
import { Drawer } from '../kit'
import { Directory } from './directory'
import { PlanDetail, ArchivePlan, PlanForm, BookingForm, ScheduleForm } from './plans'
import { Decision, FileDetail, Payment, Transfer } from './file'
import { Letter, Allot, Ballot } from './allotment'

const byId = (list) => new Map(list.map((record) => [record.id, record]))
function prepare(data) {
  return {
    ...data,
    people: byId(data.members),
    templates: byId(data.plans),
    index: byId(data.files),
    properties: byId(data.plots),
  }
}
const detail = (file, notice) => ({ title: 'File details', file, notice })
function Content({ ctx }) {
  const { file, plan, data, title } = ctx.modal
  switch (title) {
    case 'New booking':
      return <BookingForm ctx={ctx} initial={plan} />
    case 'Revise application':
      return <BookingForm ctx={ctx} file={file} data={data} />
    case 'Plan details':
      return <PlanDetail ctx={ctx} plan={plan} />
    case 'Archive plan':
    case 'Restore plan':
      return <ArchivePlan ctx={ctx} plan={plan} />
    case 'Approve booking':
    case 'Reject application':
      return <Decision ctx={ctx} file={file} />
    case 'Allotment letter':
      return <Letter ctx={ctx} file={file} data={data} />
    case 'New plan':
    case 'Edit plan':
      return <PlanForm ctx={ctx} plan={plan} />
    case 'File details':
      return <FileDetail ctx={ctx} file={file} />
    case 'Edit schedule':
      return <ScheduleForm ctx={ctx} file={file} data={data} />
    case 'Record payment':
      return <Payment ctx={ctx} file={file} data={data} />
    case 'Transfer file':
      return <Transfer ctx={ctx} file={file} data={data} />
    case 'Allot plot':
      return <Allot ctx={ctx} file={file} data={data} />
    case 'Import ballot results':
      return <Ballot ctx={ctx} />
  }
}
const tabFor = (filter) =>
  filter === 'allotments' ? 'Allotments' : filter === 'plans' ? 'Payment plans' : 'Files'
function Office({ slug, name, profile, staff, filter, refresh }) {
  const path = '/api/v1/bookings/' + slug + '/' + (staff ? 'staff' : 'office')
  const api = useCallback(
    async (b, signal, item) => {
      const response = await fetch(path + (item ? '?item=' + encodeURIComponent(item) : ''), {
        method: b ? 'POST' : 'GET',
        cache: 'no-store',
        headers: b ? { 'Content-Type': 'application/json' } : {},
        body: b ? JSON.stringify(b) : undefined,
        signal,
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result)
        throw Error(result?.error || 'Unable to load the register. Refresh and try again.')
      return result
    },
    [path],
  )
  const [v, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [modal, show] = useState(null)
  const [notice, inform] = useState(''),
    [tab, choose] = useState(tabFor(filter))
  useEffect(() => {
    if (!notice) return
    const event = setTimeout(() => inform(''), 5000)
    return () => clearTimeout(event)
  }, [notice])
  useEffect(() => {
    const ctrl = new AbortController()
    api(null, ctrl.signal)
      .then((response) => {
        if (ctrl.signal.aborted) return
        const next = prepare(response)
        set(next)
        if (filter === 'new' && next.rights.create) show({ title: 'New booking' })
        else if (next.index.has(filter)) show(detail(next.index.get(filter)))
        else if (filter && !['allotments', 'plans', 'pending'].includes(filter))
          fail('This file is unavailable for the selected society.')
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(e.message)
      })
    return () => ctrl.abort()
  }, [api, filter])
  function open(title, props = {}) {
    if (busy) return
    fail('')
    inform('')
    show({ title, ...props })
  }
  function close() {
    if (busy) return
    fail('')
    show(null)
    if (
      filter &&
      !['plans', 'allotments', 'pending'].includes(filter) &&
      location.hash === '#bookings/' + filter
    )
      history.replaceState(null, '', location.pathname + location.search + '#bookings')
  }
  function view(file) {
    fail('')
    inform('')
    show(detail(file))
  }
  async function save(body) {
    if (busy) return
    wait(true)
    fail('')
    inform('')
    let saved = false
    try {
      const result = await api({ ...body, version: v.version })
      saved = true
      refresh?.()
      const next = prepare(await api())
      set(next)
      const message = {
        book: body.id ? 'Application resubmitted' : 'Application submitted for review',
        approve: result.intermediate
          ? 'Review completed. The next approval is pending.'
          : 'Booking approved',
        reject: 'Application rejected',
        plan: 'Payment plan saved',
        archive: body.archived ? 'Plan archived' : 'Plan restored',
        schedule: 'Schedule updated',
        pay: 'Payment recorded',
        transfer: 'File transferred',
        allot: 'Plot allotted',
        import: result.count === 1 ? '1 result recorded' : result.count + ' results recorded',
      }[body.op]
      const f = next.index.get(result.id)
      if (next.templates.has(result.id)) {
        choose('Payment plans')
        show({ title: 'Plan details', plan: next.templates.get(result.id), notice: message })
      } else if (f) {
        if (body.op === 'book') choose('Files')
        show(detail(f, message))
      } else {
        show(null)
        inform(message)
        choose(body.op === 'import' ? 'Allotments' : 'Payment plans')
      }
    } catch (e) {
      if (saved) show(null)
      fail(saved ? 'Changes saved. Reload this page to see the latest records.' : e.message)
    } finally {
      wait(false)
    }
  }
  const ctx = {
    v,
    slug,
    name,
    profile,
    api,
    open,
    view,
    save,
    modal,
    fail,
    busy,
    form: {
      busy,
      cancel: () =>
        modal?.file ? view(modal.file) : modal?.plan ? open('Plan details', { plan: modal.plan }) : close(),
    },
    tab,
    switchTo: (next) => {
      choose(next)
      inform('')
    },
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
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button aria-label="Dismiss" onClick={() => inform('')}>
            ×
          </button>
        </div>
      )}
      {v ? (
        <Directory ctx={ctx} key={v.version} pending={filter === 'pending'} />
      ) : (
        !error && <p role="status">Opening booking files…</p>
      )}
      {modal && (
        <Drawer
          key={modal.title + (modal.file?.id || modal.plan?.id || '')}
          title={modal.title}
          close={close}
          busy={busy}
          problem={error}
        >
          <Content ctx={ctx} />
        </Drawer>
      )}
    </>
  )
}
export function Bookings({ ctx }) {
  const { society, actor } = ctx.data
  return (
    <Office
      key={society.slug + '/' + ctx.filter}
      slug={society.slug}
      name={society.profile.name}
      profile={society.profile}
      staff={!actor.super && !!actor.kind}
      filter={ctx.filter}
      refresh={ctx.refresh}
    />
  )
}

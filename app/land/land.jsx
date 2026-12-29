'use client'
import { useEffect, useState } from 'react'
import { Map as PlanIcon, MapPin, Files, BookOpen, Upload, Check } from 'lucide-react'
import { Drawer, Form } from '../kit'
import { MapView, ShapeFields } from './map'
import { colours } from './art'
import { request, UploadForm, Document, Archive } from './plans'
import { Register, ParcelInfo, ParcelForm, Address, Rename, Hierarchy } from './records'
import { statusKeys } from '../../lib/land/options.mjs'

function Modal({ ctx }) {
  const { name, item } = ctx.modal
  switch (name) {
    case 'Document':
      return <Document ctx={ctx} file={item} />
    case 'Upload plan':
    case 'Attach document':
      return <UploadForm ctx={ctx} parcel={item} />
    case 'Land record':
      return <ParcelInfo ctx={ctx} p={item} />
    case 'New land record':
    case 'Edit land record':
      return <ParcelForm ctx={ctx} p={item} />
    case 'Edit address':
      return <Address ctx={ctx} p={item} />
    case 'Rename location':
      return <Rename ctx={ctx} />
    case 'Address hierarchy':
      return <Hierarchy ctx={ctx} />
    case 'Archive shape':
      return (
        <Form
          {...ctx.form}
          label="Archive shape"
          onSave={() => ctx.save({ op: 'archive', id: item.id }, 'Shape archived')}
        >
          <p>Remove {item.name} from the map? The linked records and shape history will be retained.</p>
        </Form>
      )
    case 'Status colours':
      return (
        <Form {...ctx.form} onSave={(palette) => ctx.save({ op: 'palette', palette })}>
          <p>These colours apply to everyone in this society.</p>
          {statusKeys.map((k) => (
            <label key={k} className="row between">
              {k}
              <input type="color" name={k} defaultValue={ctx.palette[k]} style={{ width: 64 }} />
            </label>
          ))}
          <button
            type="button"
            className="bare"
            onClick={(e) => {
              for (const k of statusKeys) e.target.form.elements.namedItem(k).value = colours[k]
            }}
          >
            Restore original colours
          </button>
        </Form>
      )
    default:
      return <ShapeFields ctx={ctx} item={item} />
  }
}
const tabs = [
  ['Map', PlanIcon],
  ['Land records', BookOpen],
  ['Plan archive', Files],
  ['Locations', MapPin],
]
function prepare(v) {
  v.byId = new Map(v.properties.map((p) => [p.id, p]))
  v.byParcel = new Map(v.parcels.map((p) => [p.id, p]))
  v.plans = v.files.filter((f) => f.kind === 'Master plan')
  return v
}
export function Land({ ctx: parent }) {
  const { actor, society } = parent.data
  const staff = !actor.super && !!actor.kind
  const path = '/api/v1/land/' + society.slug + '/' + (staff ? 'staff' : 'office')
  const [v, set] = useState(null),
    [modal, dialog] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [notice, toast] = useState(''),
    [tab, go] = useState('Map'),
    [target, focus] = useState(null)
  useEffect(() => {
    const ctrl = new AbortController()
    request(path, null, ctrl.signal)
      .then((d) => {
        if (!ctrl.signal.aborted) {
          set(prepare(d))
          if (parent.filter) {
            const f = d.features.find((s) => s.property === parent.filter)
            const parcel = d.parcels.find((p) => p.id === parent.filter)
            if (f) focus({ shape: f.id })
            else if (parcel) dialog({ name: 'Land record', item: parcel })
            else if (d.rights.create && d.properties.some((p) => p.id === parent.filter))
              focus({ kind: 'Plot', property: parent.filter })
          }
        }
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(e.message)
      })
    return () => ctrl.abort()
  }, [path, society.revision])
  useEffect(() => {
    const id = setTimeout(() => toast(''), 3000)
    return () => clearTimeout(id)
  }, [notice])
  const open = (name, item) => {
    fail('')
    dialog({ name, item })
  }
  const close = () => {
    if (!busy) {
      fail('')
      dialog(null)
    }
  }
  const showMap = (t) => {
    close()
    focus(t)
    go('Map')
  }
  async function perform(action, msg = 'Changes saved') {
    if (busy) return
    wait(true)
    fail('')
    try {
      const after = await action()
      const next = prepare(await request(path))
      set(next)
      dialog(null)
      toast(msg)
      after?.(next)
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  const save = (b, msg, callback) =>
    perform(async () => {
      const res = await request(path, { ...b, version: v.version })
      return (data) => callback?.(data, res)
    }, msg)
  const hierarchy = (levels) =>
    perform(async () => {
      await request(
        '/api/v1/societies/' + society.slug + '/rules',
        { key: 'properties', value: { ...society.rules.properties, levels }, revision: society.revision },
        undefined,
        'PATCH',
      )
      location.reload()
    })
  const ctx = {
    v,
    path,
    busy,
    modal,
    open,
    close,
    save,
    perform,
    showMap,
    hierarchy,
    form: { busy, cancel: close },
    palette: { ...colours, ...v?.palette },
    registry: (id) => '#registry/' + id,
  }
  const warning = (
    <div className="error" role="alert">
      {error}{' '}
      <button className="bare" onClick={() => location.reload()}>
        Reload
      </button>
    </div>
  )
  if (!v) return error ? warning : <p>Opening land register…</p>
  const file = v.plans.find((f) => f.id === v.active_plan)
  return (
    <section className="lm">
      <div className="row between wrap lm-title">
        <div>
          <h1>Land &amp; master plan</h1>
          <small>
            {society.profile.name} · {v.features.filter((f) => f.property).length} of {v.properties.length}{' '}
            properties mapped{v.rights.records ? ' · ' + v.parcels.length + ' land records' : ''}
          </small>
        </div>
        {v.rights.create && tab !== 'Plan archive' && (
          <button className="btn" onClick={() => open('Upload plan')}>
            <Upload size={16} />
            Upload plan
          </button>
        )}
      </div>
      <div className="lm-tabs">
        {tabs
          .filter(([k]) => k !== 'Land records' || v.rights.records)
          .map(([k, I]) => (
            <button
              key={k}
              aria-pressed={tab === k}
              onClick={() => {
                if (tab !== k) {
                  focus(null)
                  go(k)
                  fail('')
                }
              }}
            >
              <I size={17} />
              {k}
            </button>
          ))}
      </div>
      {error && !modal && warning}
      {tab === 'Map' ? (
        <>
          <MapView ctx={ctx} target={target} />
          <div className="row wrap between lm-note">
            <small>
              {society.slug === 'foechs'
                ? 'FOECHS sample geometry · Illustrative only'
                : 'Local drawing coordinates'}{' '}
              · Not for survey measurements
            </small>
            {file ? (
              <button className="bare" onClick={() => open('Document', file)}>
                <Files size={15} />
                {file.title}
              </button>
            ) : (
              <button className="bare" onClick={() => go('Plan archive')}>
                View plan archive
              </button>
            )}
          </div>
        </>
      ) : tab === 'Plan archive' ? (
        <Archive ctx={ctx} />
      ) : (
        <Register key={tab} ctx={ctx} locations={tab === 'Locations'} />
      )}
      {modal && (
        <Drawer key={modal.name} title={modal.name} busy={busy} close={close} problem={error}>
          <Modal ctx={ctx} />
        </Drawer>
      )}
      {notice && (
        <div className="toast row" role="status">
          <Check size={17} />
          {notice}
        </div>
      )}
    </section>
  )
}

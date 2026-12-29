import { useEffect, useRef, useState, useMemo } from 'react'
import {
  ChevronDown,
  Eye,
  EyeOff,
  Expand,
  FileText,
  Files as FilesIcon,
  Focus,
  Layers3,
  Minimize,
  Minus,
  Move,
  PenLine,
  Plus,
  Redo2,
  Scan,
  Search,
  Trash2,
  Undo2,
  X,
  MapPin,
  ArrowUpRight,
} from 'lucide-react'
import {
  bounds,
  kinds,
  shapeLabel,
  statusKeys,
  styles,
  defaults,
  registration,
  simplePolygon,
} from '../../lib/land/options.mjs'
import { Feature, Road, Definitions } from './art'
import { usePlan } from './plans'

const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const round = (n) => Math.round(n * 10) / 10
const midpoint = ([x, y], [u, v]) => [round((x + u) / 2), round((y + v) / 2)]
const scale = (n) => clamp(n, 0.06, 32)
const layers = ['Boundary', 'Zone', 'Road', 'Park', 'Water', 'Facility', 'Plot', 'Label', 'Parcel']
const frame = { x: 600, y: 400, z: 1 }
function Icon({ name, icon: I, onClick, active, disabled }) {
  return (
    <button
      type="button"
      className={'ico' + (active ? ' picked' : '')}
      title={name}
      aria-label={name}
      onClick={onClick}
      disabled={disabled}
    >
      <I size={18} />
    </button>
  )
}
function Side({ title, close, children }) {
  return (
    <aside className="lm-side">
      <header className="between row">
        <h3>{title}</h3>
        <Icon name="Close panel" icon={X} onClick={close} />
      </header>
      {children}
    </aside>
  )
}
function layerList(rights) {
  return kinds.filter((k) => k !== 'Parcel' || rights.records)
}
function Layers({ ctx, pref, patch, file, close }) {
  const { rights } = ctx.v
  return (
    <Side title="Map layers" close={close}>
      <div className="lm-style">
        {styles.map((s) => (
          <button key={s} aria-pressed={pref.style === s} onClick={() => patch({ style: s })}>
            <i className={s} />
            {s}
          </button>
        ))}
      </div>
      {file && (
        <>
          <label>
            <input
              type="checkbox"
              checked={pref.overlay}
              onChange={() => patch({ overlay: !pref.overlay })}
            />{' '}
            {file.title}
          </label>
          <label>
            Plan opacity · {pref.opacity}%
            <input
              type="range"
              value={pref.opacity}
              onChange={(e) => patch({ opacity: +e.target.value })}
            />
          </label>
          <button className="bare" onClick={() => ctx.open('Document', file)}>
            <FileText size={16} />
            View original
          </button>
        </>
      )}
      <div className="lm-checks">
        {layerList(rights).map((k) => {
          const hidden = pref.hidden.includes(k),
            I = hidden ? EyeOff : Eye
          return (
            <button
              key={k}
              aria-pressed={!hidden}
              onClick={() =>
                patch({ hidden: hidden ? pref.hidden.filter((x) => x !== k) : [...pref.hidden, k] })
              }
            >
              <I size={16} />
              {k}
              <small>{ctx.v.features.filter((f) => f.kind === k).length}</small>
            </button>
          )
        })}
      </div>
      {[
        ['labels', 'Show labels'],
        ['footprints', 'Illustrate completed buildings'],
      ].map(([k, l]) => (
        <label key={k}>
          <input type="checkbox" checked={pref[k]} onChange={() => patch({ [k]: !pref[k] })} /> {l}
        </label>
      ))}
      <div className="row between">
        <button className="bare" onClick={() => patch(defaults)}>
          Reset
        </button>
        {rights.palette && (
          <button className="bare" onClick={() => ctx.open('Status colours')}>
            Edit colours
          </button>
        )}
      </div>
      <button
        className="btn dark"
        disabled={ctx.busy}
        onClick={() => ctx.save({ ...pref, op: 'preferences' }, 'Map preferences saved', close)}
      >
        Save my view
      </button>
    </Side>
  )
}
function FeaturePanel({ ctx, f, close, begin, focus }) {
  const { byId, byParcel, rights, parcels } = ctx.v
  const p = byId.get(f.property),
    parcel = byParcel.get(f.parcel)
  return (
    <Side title={f.kind} close={close}>
      <div className="lm-heading">
        <h2>{p?.location.Property || parcel?.label || f.name}</h2>
        {p && (
          <>
            <p>{p.address}</p>
            <div className="lm-status">
              <i style={{ background: ctx.palette[p.color] }} />
              {p.status}
            </div>
            <small>{[p.type, p.size].filter(Boolean).join(' · ')}</small>
          </>
        )}
      </div>
      {p && rights.registry && (
        <a className="btn dark" href={ctx.registry(p.id)}>
          Open property <ArrowUpRight size={16} />
        </a>
      )}
      {p && !p.unit && rights.location && (
        <button className="bare" onClick={() => ctx.open('Edit address', p)}>
          Edit address
        </button>
      )}
      {parcels
        .filter((x) => x.id === parcel?.id || x.properties.includes(f.property))
        .map((x) => (
          <button key={x.id} className="bare" onClick={() => ctx.open('Land record', x)}>
            <FileText size={16} />
            {x.label}
          </button>
        ))}
      <div className="lm-sep" />
      <button className="btn" onClick={() => focus(f)}>
        <Focus size={16} />
        Zoom to selection
      </button>
      {rights.edit && (
        <button className="btn" onClick={() => begin(f)}>
          <PenLine size={15} />
          Edit {f.kind === 'Label' ? 'label' : f.kind === 'Road' ? 'road' : 'boundary'}
        </button>
      )}
      {rights.remove && (
        <button className="bare" onClick={() => ctx.open('Archive shape', f)}>
          <Trash2 size={15} />
          Archive shape
        </button>
      )}
    </Side>
  )
}
function Align({ ctx, align, change, file, plan, pref, patch, cancel, done }) {
  const a = align.a
  return (
    <Side title="Align plan" close={cancel}>
      <strong>{file.title}</strong>
      <p>Drag the image to move it. Adjust scale and rotation to match visible landmarks.</p>
      {plan.pages > 1 && (
        <label>
          Page
          <input
            type="number"
            min={1}
            max={plan.pages}
            value={a.page}
            onChange={(e) => change({ page: clamp(+e.target.value, 1, plan.pages) })}
          />
        </label>
      )}
      {[
        ['scale', 'Scale', 0.02, 30, 0.01],
        ['angle', 'Rotation (°)', -360, 360, 0.1],
        ['x', 'Horizontal', -10000, 10000, 1],
        ['y', 'Vertical', -10000, 10000, 1],
      ].map(([k, label, min, max, step]) => (
        <label className="lm-tune" key={k}>
          {label}
          <input
            type="number"
            step={step}
            min={min}
            max={max}
            value={a[k]}
            onChange={(e) => change({ [k]: clamp(+e.target.value, min, max) })}
          />
        </label>
      ))}
      <label>
        Opacity · {pref.opacity}%
        <input type="range" value={pref.opacity} onChange={(e) => patch({ opacity: +e.target.value })} />
      </label>
      <button className="bare" onClick={() => change(registration)}>
        Reset alignment
      </button>
      <button
        className="btn dark"
        disabled={!plan.src || ctx.busy}
        onClick={() => ctx.save({ op: 'plan', id: file.id, alignment: a }, 'Plan aligned', done)}
      >
        Use this plan
      </button>
    </Side>
  )
}
export function MapView({ ctx, target }) {
  const { v, palette } = ctx
  const { byId, byParcel, rights, features } = v
  const [trace, tracing] = useState(false),
    [compare, split] = useState(false)
  const [cam, setCam] = useState(frame),
    [expanded, expand] = useState(false),
    [pref, config] = useState(v.preferences),
    [search, find] = useState(''),
    [panel, show] = useState(''),
    [selected, select] = useState(null),
    [filter, match] = useState(''),
    [draft, draw] = useState(null),
    [align, position] = useState(null),
    [history, stack] = useState({ undo: [], redo: [] }),
    [vertex, pick] = useState(null),
    [pan, hand] = useState(false)
  const canvas = useRef(),
    drag = useRef(null),
    touch = useRef(new Map())
  const patch = (part) => config((p) => ({ ...p, ...part }))
  const change = (part) => position((s) => ({ ...s, a: { ...s.a, ...part } }))
  const file = v.plans.find((f) => f.id === (align?.id || v.active_plan)),
    a = align?.a || file?.alignment
  const plan = usePlan(ctx.path, align || pref.overlay || compare || trace ? file : null, a?.page)
  const editing = draft || align
  const current = features.find((f) => f.id === selected)
  const box = cam.z
  const visible = useMemo(
    () => features.filter((f) => !pref.hidden.includes(f.kind) && draft?.id !== f.id),
    [features, pref.hidden, draft?.id],
  )
  const clear = () => {
    select(null)
    show('')
    find('')
  }
  function fit() {
    const points = features.flatMap((f) => f.points)
    if (!points.length) return setCam(frame)
    const b = bounds(points)
    setCam({ ...b, z: scale(Math.min(1140 / Math.max(b.w, 1), 710 / Math.max(b.h, 1), 2)) })
  }
  function focus(f) {
    const b = bounds(f.points)
    const z = scale(Math.min(4, 620 / Math.max(1, b.w), 400 / Math.max(1, b.h)))
    const narrow = canvas.current.clientWidth <= 600
    setCam({ x: b.x + (narrow ? 0 : 165) / z, y: b.y + (narrow ? 180 : 0) / z, z })
    select(f.id)
    split(false)
    show('')
    find('')
    match('')
    patch({ hidden: pref.hidden.filter((k) => k !== f.kind) })
  }
  function begin(f) {
    clear()
    match('')
    pick(null)
    hand(false)
    split(false)
    tracing(!!file && pref.overlay)
    stack({ undo: [], redo: [] })
    draw({ ...f, points: f.points || [], name: f.name || '', width: f.width || 22 })
  }
  function cancel() {
    tracing(false)
    draw(null)
    position(null)
    clear()
    hand(false)
  }
  useEffect(() => {
    if (target?.plan) {
      clear()
      draw(null)
      split(false)
      hand(false)
      const f = v.plans.find((f) => f.id === target.plan)
      if (f) {
        position({ id: f.id, a: { ...f.alignment, page: target.page } })
        patch({ overlay: true })
      }
    } else if (target?.shape) focus(features.find((x) => x.id === target.shape))
    else if (target?.kind) begin(target)
    else fit()
  }, [target])
  useEffect(() => {
    const key = (e) => {
      if (ctx.modal || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return
      if (e.key === 'Escape') {
        if (!editing) {
          clear()
          split(false)
          expand(false)
        } else hand(false)
      }
      if (e.key === '+' || e.key === '-')
        setCam((c) => ({ ...c, z: scale(c.z * (e.key === '+' ? 1.25 : 0.8)) }))
    }
    const wheel = (e) => {
      e.preventDefault()
      const [x, y] = point(e)
      const z = scale(cam.z * Math.exp(-clamp(e.deltaY, -120, 120) * 0.0025))
      setCam({ x: x + ((cam.x - x) * cam.z) / z, y: y + ((cam.y - y) * cam.z) / z, z })
    }
    const el = canvas.current
    window.addEventListener('keydown', key)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      window.removeEventListener('keydown', key)
      el.removeEventListener('wheel', wheel)
    }
  })
  function point(e) {
    const t = canvas.current.getScreenCTM().inverse()
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(t)
    return [p.x, p.y]
  }
  function update(points, save = true) {
    if (save) stack({ undo: [...history.undo.slice(-59), draft.points], redo: [] })
    draw({ ...draft, points })
  }
  function undo(action) {
    const other = action === 'undo' ? 'redo' : 'undo'
    const src = history[action]
    if (!src.length) return
    stack({ [action]: src.slice(0, -1), [other]: [...history[other], draft.points] })
    pick(null)
    update(src.at(-1), false)
  }
  function pinch() {
    const [[a, b], [c, d]] = [...touch.current.values()]
    return { x: (a + c) / 2, y: (b + d) / 2, len: Math.max(1, Math.hypot(a - c, b - d)) }
  }
  function down(e) {
    if (e.button !== 0 || ctx.busy) return
    const svg = canvas.current
    svg.setPointerCapture(e.pointerId)
    touch.current.set(e.pointerId, [e.clientX, e.clientY])
    const [x, y] = point(e),
      units = svg.getScreenCTM().a
    if (touch.current.size === 2) {
      drag.current = { pinch: pinch(), cam, units }
      return
    }
    const { node, mid, move } = e.target.dataset
    const id = e.target.closest('[data-shape]')?.dataset.shape
    const d = {
      start: [x, y],
      x: e.clientX,
      y: e.clientY,
      id,
      node,
      move,
      units,
      cam,
      base: draft?.points,
      a,
      pan,
    }
    if (!pan && draft && mid != null) {
      const pts = [...draft.points]
      pts.splice(+mid + 1, 0, midpoint(pts[+mid], pts[(+mid + 1) % pts.length]))
      update(pts)
      pick(+mid + 1)
      d.node = String(+mid + 1)
      d.base = pts
      d.insert = true
    } else if (node != null) pick(+node)
    drag.current = d
  }
  function motion(e) {
    const d = drag.current
    if (!d || !touch.current.has(e.pointerId)) return
    touch.current.set(e.pointerId, [e.clientX, e.clientY])
    if (d.pinch) {
      if (touch.current.size !== 2) return
      const p = pinch(),
        s = d.pinch,
        z = scale((d.cam.z * p.len) / s.len)
      const r = canvas.current.getBoundingClientRect()
      const coord = (k, center) => d.cam[k] + (s[k] - center - ((p[k] - center) * d.cam.z) / z) / d.units
      setCam({ z, x: coord('x', r.x + r.width / 2), y: coord('y', r.y + r.height / 2) })
      return
    }
    const dx = (e.clientX - d.x) / d.units,
      dy = (e.clientY - d.y) / d.units
    if (!d.moved && Math.hypot(dx, dy) * d.units < 3) return
    if (align && !d.pan) change({ x: round(d.a.x + dx), y: round(d.a.y + dy) })
    else if (!d.pan && draft && (d.node != null || d.move)) {
      update(
        d.base.map(([x, y], i) => (d.move || i === +d.node ? [round(x + dx), round(y + dy)] : [x, y])),
        !d.moved && !d.insert,
      )
    } else setCam({ ...d.cam, x: d.cam.x - dx, y: d.cam.y - dy })
    d.moved = true
  }
  function up(e) {
    touch.current.delete(e.pointerId)
    const d = drag.current
    drag.current = null
    if (
      !d ||
      d.moved ||
      d.pinch ||
      d.pan ||
      d.node != null ||
      d.insert ||
      align ||
      e.type === 'pointercancel'
    )
      return
    if (draft) {
      const p = d.start.map(round)
      if (d.move) return
      update(draft.kind === 'Label' ? [p] : [...draft.points, p])
      pick(null)
    } else {
      clear()
      split(false)
      select(d.id || null)
    }
  }
  const hits =
    panel === 'search'
      ? features
          .filter((f) =>
            (shapeLabel(f, byId, byParcel) + ' ' + f.name + ' ' + (byParcel.get(f.parcel)?.khewat || ''))
              .toLowerCase()
              .includes(search.trim().toLowerCase()),
          )
          .slice(0, 24)
      : []
  const toggle = (k) => {
    clear()
    split(false)
    show(panel === k ? '' : k)
  }
  const pts = draft?.points || [],
    poly = draft && !['Road', 'Label'].includes(draft.kind)
  const valid = poly
    ? pts.length >= 3 && simplePolygon(pts)
    : draft?.kind === 'Label'
      ? pts.length === 1
      : pts.length > 1
  const title = draft?.id ? 'Edit shape' : 'Save shape'
  const enabledShape = layerList(rights)
  const choices = statusKeys.filter((k) =>
    features.some((f) => f.kind === 'Plot' && (byId.get(f.property)?.color || 'Other') === k),
  )
  const blocked = panel === 'layers' || align || current || compare
  return (
    <div
      className={
        'lm-map' +
        (pref.style === 'Blueprint' ? ' lm-blue' : '') +
        (expanded ? ' lm-full' : '') +
        (editing ? ' drawing' : '') +
        (blocked ? ' has-side' : '')
      }
    >
      <svg
        className="lm-svg"
        ref={canvas}
        viewBox={[cam.x - 600 / box, cam.y - 400 / box, 1200 / box, 800 / box].join(' ')}
        style={{ cursor: align || pan ? 'move' : draft ? 'crosshair' : 'grab' }}
        onPointerDown={down}
        onPointerMove={motion}
        onPointerUp={up}
        onPointerCancel={up}
        aria-label="Interactive master plan"
      >
        <Definitions style={pref.style} />
        <rect x="-30000" y="-30000" width="60000" height="60000" fill="url(#lmGrid)" />
        {plan.src && (align || pref.overlay || trace) && (
          <image
            href={plan.src}
            x="-600"
            y="-400"
            width="1200"
            height="800"
            opacity={trace ? 1 : pref.opacity / 100}
            transform={`translate(${a.x} ${a.y}) rotate(${a.angle}) scale(${a.scale})`}
          />
        )}
        <g opacity={align ? 0.38 : trace ? 0.1 : draft ? 0.65 : 1}>
          {layers.map((k) => {
            const list = visible.filter((f) => f.kind === k)
            if (k === 'Road')
              return [true, false].map((base) =>
                list.map((f) => <Road key={f.id + base} f={f} base={base} style={pref.style} />),
              )
            return list.map((f) => (
              <Feature
                key={f.id}
                f={f}
                p={byId.get(f.property)}
                parcel={byParcel.get(f.parcel)}
                pref={pref}
                palette={palette}
                selected={f.id === selected}
                muted={!!filter && k === 'Plot' && (byId.get(f.property)?.color || 'Other') !== filter}
              />
            ))
          })}
        </g>
        {draft && (
          <g pointerEvents={pan ? 'none' : 'auto'}>
            {pts.length > 1 && (
              <polyline
                data-move="yes"
                points={(poly ? [...pts, pts[0]] : pts).join(' ')}
                strokeWidth={poly ? 3 / box : draft.width}
                fill={poly ? '#ef815733' : 'none'}
                stroke="var(--accent)"
                opacity=".86"
                strokeLinejoin="round"
              />
            )}
            {pts.map(([x, y], i) => {
              const [u, w] = midpoint(pts[i], pts[(i + 1) % pts.length])
              return (
                <g key={i}>
                  {((poly && pts.length >= 3) || i < pts.length - 1) && (
                    <circle
                      data-mid={i}
                      cx={u}
                      cy={w}
                      r={6 / box}
                      fill="var(--coral)"
                      stroke="white"
                      strokeWidth={1.5 / box}
                    />
                  )}
                  <circle
                    data-node={i}
                    cx={x}
                    cy={y}
                    r={9 / box}
                    fill={i === vertex ? 'var(--ink)' : 'white'}
                    stroke="var(--accent)"
                    strokeWidth={3 / box}
                  />
                </g>
              )
            })}
          </g>
        )}
      </svg>

      {!editing && (
        <div className="lm-tools">
          <div className="lm-search lm-float">
            <Search size={18} />
            <input
              aria-label="Search map"
              type="search"
              placeholder="Find a plot or road"
              value={search}
              onFocus={() => {
                select(null)
                show('search')
              }}
              onChange={(e) => {
                find(e.target.value)
                show('search')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hits[0]) focus(hits[0])
              }}
            />
            {panel === 'search' && <Icon name="Clear search" icon={X} onClick={clear} />}
            {panel === 'search' && (
              <div className="lm-results lm-float">
                {hits.length ? (
                  hits.map((f) => (
                    <button key={f.id} onClick={() => focus(f)}>
                      <MapPin size={15} />
                      {shapeLabel(f, byId, byParcel)}
                    </button>
                  ))
                ) : (
                  <span>No mapped locations found</span>
                )}
              </div>
            )}
          </div>
          <div className="lm-float lm-modes">
            <button onClick={() => toggle('layers')} aria-label="Layers">
              <Layers3 size={18} />
              <span>Layers</span>
            </button>
            <Icon
              icon={expanded ? Minimize : Expand}
              name={expanded ? 'Exit full screen' : 'Full screen'}
              onClick={() => expand(!expanded)}
            />
          </div>
        </div>
      )}
      {!editing && rights.create && (
        <div className="lm-draw">
          <button
            className="btn dark"
            disabled={ctx.busy}
            onClick={() => toggle('draw')}
            aria-expanded={panel === 'draw'}
          >
            <PenLine size={16} />
            Draw
            <ChevronDown size={14} />
          </button>
          {panel === 'draw' && (
            <div className="lm-dropdown lm-float">
              {enabledShape.map((k) => (
                <button key={k} onClick={() => begin({ kind: k })}>
                  {k}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {!editing && file && panel !== 'layers' && !current && (
        <button
          className="lm-compare lm-float"
          aria-pressed={compare}
          onClick={() => {
            clear()
            split(!compare)
          }}
        >
          <FilesIcon size={16} />
          {compare ? 'Close comparison' : 'Compare plan'}
        </button>
      )}
      {compare && file && !editing && (
        <aside className="lm-compare-sheet lm-float">
          <header className="row between">
            <strong>{file.title}</strong>
            <Icon name="Close comparison" icon={X} onClick={() => split(false)} />
          </header>
          {plan.src ? <img src={plan.src} alt={file.title} /> : plan.error || 'Loading…'}
          <button className="bare" onClick={() => ctx.open('Document', file)}>
            View original
          </button>
        </aside>
      )}
      {draft && (
        <div className="lm-edit lm-float">
          <strong>
            {draft.kind} · {pts.length}
          </strong>
          {file && (
            <Icon name="Trace original" icon={FilesIcon} active={trace} onClick={() => tracing(!trace)} />
          )}
          <Icon name="Move map" icon={Move} active={pan} onClick={() => hand(!pan)} />
          <Icon name="Undo" icon={Undo2} disabled={!history.undo.length} onClick={() => undo('undo')} />
          <Icon name="Redo" icon={Redo2} disabled={!history.redo.length} onClick={() => undo('redo')} />
          <Icon
            name="Delete corner"
            icon={Trash2}
            disabled={vertex == null}
            onClick={() => {
              update(pts.filter((_, i) => i !== vertex))
              pick(null)
            }}
          />
          <button
            className="btn small dark"
            disabled={!valid}
            onClick={() =>
              ctx.open(title, {
                ...draft,
                done: (id) => {
                  cancel()
                  patch({ hidden: pref.hidden.filter((k) => k !== draft.kind) })
                  select(id)
                },
              })
            }
          >
            Finish
          </button>
          <Icon name="Cancel drawing" icon={X} onClick={cancel} />
        </div>
      )}
      {align && (
        <div className="lm-edit lm-float">
          <button className="btn small" onClick={() => hand(!pan)}>
            <Move size={16} />
            {pan ? 'Moving map' : 'Moving plan'}
          </button>
        </div>
      )}
      {panel === 'layers' && (
        <Layers
          {...{ ctx, pref, patch, file }}
          close={() => show((active) => (active === 'layers' ? '' : active))}
        />
      )}
      {align && (
        <Align {...{ ctx, pref, patch, file, plan, align, change }} cancel={cancel} done={cancel} />
      )}
      {!editing && current && (
        <FeaturePanel ctx={ctx} f={current} close={clear} begin={begin} focus={focus} />
      )}
      {!blocked && (
        <div className="lm-north">
          <b>N</b>
          <svg width="22" height="24" viewBox="0 0 22 24">
            <path d="M11 1 1 23 11 17 21 23Z" fill="currentColor" />
            <path d="M11 1V17L21 23Z" fill="var(--coral)" />
          </svg>
        </div>
      )}
      <div className="lm-zoom lm-float">
        <Icon icon={Plus} name="Zoom in" onClick={() => setCam({ ...cam, z: scale(cam.z * 1.32) })} />
        <small>{Math.round(box * 100)}%</small>
        <Icon icon={Minus} name="Zoom out" onClick={() => setCam({ ...cam, z: scale(cam.z / 1.32) })} />
        <Icon icon={Scan} name="Fit map" onClick={fit} />
      </div>
      {draft ? (
        <div className="lm-help lm-float">
          {pan
            ? 'Move mode is on. Toggle the arrows to draw.'
            : draft.kind === 'Label'
              ? 'Tap to place label'
              : poly && pts.length >= 3 && !valid
                ? 'Edges cannot cross. Move or undo a corner.'
                : 'Tap to add points. Drag a corner or the shape. Select a small dot to insert a point.'}
        </div>
      ) : (
        !align && (
          <div className="lm-legend lm-float">
            {choices.map((k) => (
              <button key={k} aria-pressed={filter === k} onClick={() => match(filter === k ? '' : k)}>
                <i style={{ background: palette[k] }} />
                {k}
              </button>
            ))}
          </div>
        )
      )}
      {file && (pref.overlay || align) && !plan.src && (
        <div className="lm-loading">{plan.error || 'Loading plan…'}</div>
      )}
      {!features.length && !file && !editing && (
        <div className="lm-empty">
          No shapes yet. {rights.create ? 'Upload a plan or draw the first boundary.' : ''}
        </div>
      )}
    </div>
  )
}
export function ShapeFields({ ctx, item }) {
  const { features, parcels, properties } = ctx.v
  const plot = item.kind === 'Plot',
    parcel = item.kind === 'Parcel'
  const choices = plot
    ? properties.filter((p) => !features.some((f) => f.id !== item.id && f.property === p.id))
    : parcels
  const [ref, choose] = useState(item.property || item.parcel || '')
  const record = choices.find((p) => p.id === ref)
  const { done, ...data } = item
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const b = Object.fromEntries(new FormData(e.target))
        ctx.save(
          {
            ...data,
            ...b,
            op: 'feature',
            width: +(b.width || 18),
            name: plot && ref ? record.location.Property : parcel ? record.khasra : b.name,
          },
          'Map updated',
          (_, r) => done(r.id),
        )
      }}
    >
      <fieldset className="stack" disabled={ctx.busy}>
        <p>
          {item.kind} · {item.points.length} points
        </p>
        {plot || parcel ? (
          <label className="field">
            {plot ? 'Registered property' : 'Land record'}
            <select
              required={parcel}
              value={ref}
              onChange={(e) => choose(e.target.value)}
              name={plot ? 'property' : 'parcel'}
            >
              <option value="">{plot ? 'Unlinked plot' : 'Select a record'}</option>
              {choices.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.address || p.label}
                </option>
              ))}
            </select>
            {!choices.length && (
              <small>
                {plot
                  ? 'All registered properties are mapped. You can link this outline to a new property later.'
                  : 'Create a land record first.'}
              </small>
            )}
          </label>
        ) : null}
        {((!plot && !parcel) || (plot && !ref)) && (
          <label className="field">
            Name
            <input required name="name" maxLength={100} defaultValue={item.name} />
          </label>
        )}
        {item.kind === 'Road' && (
          <label className="field">
            Road width in map units
            <input name="width" type="number" min="2" max="150" defaultValue={item.width} required />
          </label>
        )}
        <button className="btn dark">Save to map</button>
      </fieldset>
    </form>
  )
}

'use client'
import { useState, useEffect } from 'react'
import { Field } from '../kit'
import { Facts, Select, Uploads, Note } from '../cases/shared'

function Pass({ id, slug }) {
  const [src, set] = useState('')
  useEffect(() => {
    let active = true
    import('qrcode')
      .then((q) =>
        q.default.toDataURL(location.origin + '/' + slug + '/staff#visitors/' + id, { width: 200 }),
      )
      .then((url) => {
        if (active) set(url)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [id, slug])
  return src ? (
    <div>
      <img alt="Visitor reference for gate staff" src={src} />
      <small>Scan to open this pass in the staff portal. Confirm its current status before entry.</small>
    </div>
  ) : null
}
export function New({ ctx: { v, save, busy } }) {
  const [documents, setDocs] = useState([])
  const c = v.code
  return (
    <form
      className="case-stack pad"
      onSubmit={(e) => {
        e.preventDefault()
        const values = Object.fromEntries(new FormData(e.currentTarget))
        save({ ...values, op: 'apply', documents, floors: Number(values.floors), area: Number(values.area) })
      }}
    >
      <Select label="Property" name="property">
        <option value="">Choose an address</option>
        {v.properties.map((p) => (
          <option key={p.id} value={p.id}>
            {p.address}
          </option>
        ))}
      </Select>
      {c === '12' && (
        <>
          <Select label="Project" name="kind">
            <option>New build</option>
            <option>Extension</option>
            <option>Alteration</option>
          </Select>
          <Field label="Architect" name="architect" />
          <div className="case-pair">
            <Field label="Floors" type="number" min="1" max="150" name="floors" />
            <Field label="Covered area (sq ft)" name="area" type="number" step="0.01" min="0.01" />
          </div>
        </>
      )}
      {c === '15' && (
        <>
          <Field label="Registration number" name="plate" />
          <Field label="Make and model" name="vehicle" />
          <Field label="Colour" name="colour" />
          {v.features.parking && <Field label="Parking bay (optional)" name="bay" required={false} />}
        </>
      )}
      {c === '16' && (
        <>
          <Field label="Worker name" name="name" />
          <Field label="Job" name="role" />
          <Field label="Worker ID" name="badge" />
          <Field label="Shift" name="shift" />
          <Field label="Valid through" name="ends" type="date" min={v.day} />
          {v.features.police && <Note>Police verification is required for approval.</Note>}
        </>
      )}
      {c === '17' && (
        <>
          <Field label="Visitor name" name="name" />
          <Field label="Purpose" name="purpose" />
          <Field type="date" name="starts" label="First visit" min={v.day} defaultValue={v.day} />
          <Field type="date" name="ends" label="Valid through" min={v.day} defaultValue={v.day} />
          {v.features.recurring && (
            <label>
              <input type="checkbox" name="recurring" /> Allow repeat visits
            </label>
          )}
        </>
      )}
      {c === '18' && (
        <>
          <Note>
            For immediate help, call the appropriate emergency service. Reports enter the office work queue.
          </Note>
          <Select name="priority" label="Priority">
            <option>Routine</option>
            <option>Urgent</option>
            <option>Critical</option>
          </Select>
          <Field name="category" label="Incident category" />
          <Field name="location" label="Incident location" />
          <Field name="description" label="What happened?" maxLength={450} />
        </>
      )}
      <Uploads
        value={documents}
        onChange={setDocs}
        labels={c === '12' ? ['Building plan'] : c === '16' ? ['Police verification'] : []}
      />
      <button className="btn dark" disabled={busy}>
        Submit
      </button>
    </form>
  )
}
export function Detail({ ctx: { v, save, busy }, item }) {
  const [responder, setResponder] = useState('')
  const [gate, setGate] = useState('')
  const [verified, confirm] = useState(false)
  const [note, setNote] = useState('')
  const { status, id, data, review } = item
  const c = v.code,
    r = v.rights
  function action(op, label, main = false) {
    return (
      <button
        className={main ? 'btn dark' : 'btn'}
        disabled={busy}
        onClick={() => save({ id, op, note, verified, gate, responder })}
      >
        {label}
      </button>
    )
  }
  return (
    <>
      {c === '17' && (
        <>
          <Facts
            rows={[
              ['Visitor', data.name],
              ['Purpose', data.purpose],
              ['From', data.starts],
              ['Through', data.ends],
              ['Visits', data.recurring ? 'Recurring' : 'Single'],
            ]}
          />
          {v.features.qr && status === 'Active' && v.day <= data.ends && <Pass id={id} slug={v.slug} />}
          {!v.resident && r.edit && ['Active', 'Inside'].includes(status) && (
            <div className="case-box">
              <Field label="Gate" value={gate} onChange={(e) => setGate(e.target.value)} />
              {status === 'Inside' ? action('exit', 'Record exit', true) : action('enter', 'Check in', true)}
            </div>
          )}
        </>
      )}
      {c === '18' && (
        <>
          <Facts
            rows={[
              ['Priority', data.priority],
              ['Category', data.category],
              ['Location', data.location],
              ['Report', data.description],
              ['Responder', data.responder],
            ]}
          />
          {!v.resident && status === 'Pending' && r.approve && (
            <Field label="Response team" value={responder} onChange={(e) => setResponder(e.target.value)} />
          )}
        </>
      )}
      {c === '16' && (
        <Facts
          rows={[
            ['Name', data.name],
            ['Role', data.role],
            ['Worker ID', data.badge],
            ['Shift', data.shift],
            ['Valid through', data.ends],
          ]}
        />
      )}
      {c === '15' && (
        <Facts
          rows={[
            ['Registration', data.plate],
            ['Vehicle', data.vehicle],
            ['Colour', data.colour],
            ['Parking bay', data.bay],
          ]}
        />
      )}
      {c === '12' && (
        <Facts
          rows={[
            ['Architect', data.architect],
            ['Covered area', data.area + ' sq ft'],
            ['Floors', data.floors],
            ['Inspections', data.inspections.length],
          ]}
        />
      )}
      {!v.resident && (!item.closed_at || status === 'Active' || status === 'Inside') && (
        <div className="case-stack">
          {c === '16' && status === 'Pending' && (data.police || v.features.police) && (
            <label>
              <input type="checkbox" checked={verified} onChange={(e) => confirm(e.target.checked)} /> Police
              verification checked
            </label>
          )}
          <Field
            label="Decision or inspection note"
            required={false}
            maxLength={250}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="row wrap">
            {c === '18' && status === 'Responding' && (
              <>
                {r.edit && action('progress', 'Add update')}
                {r.approve && action('resolve', 'Resolve', true)}
              </>
            )}
            {status === 'Active' && r.edit && action('revoke', 'Revoke pass')}
            {status === 'Pending' && (
              <>
                {r.approve &&
                  (!review || review.approve) &&
                  (c === '18'
                    ? action('respond', 'Assign response', true)
                    : action('approve', 'Approve', true))}
                {r.reject && (!review || review.reject) && action('reject', 'Reject')}
              </>
            )}
            {c === '12' && status !== 'Pending' && (
              <>
                {r.edit && (
                  <>
                    {action('pass', 'Pass inspection')}
                    {action('stop', 'Stop work')}
                  </>
                )}
                {r.approve && status === 'Inspected' && action('complete', 'Complete project', true)}
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}

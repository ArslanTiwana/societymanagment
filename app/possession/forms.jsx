'use client'

import { useState } from 'react'
import { CalendarDays, ClipboardCheck, Ruler, KeyRound } from 'lucide-react'
import { Field, Form, date } from '../kit'
import { Uploads, Select, Facts, Note } from '../cases/shared'
import { compareArea, propertyChecks, fileChecks, units, maxRupees } from '../../lib/possession/area.mjs'

const money = (n) => 'Rs ' + Number(n).toLocaleString('en-PK')
const turn = (text) =>
  text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
function Amount({ label, ...rest }) {
  return (
    <Field label={label} type="number" min={0} max={maxRupees} step={1} inputMode="numeric" {...rest} />
  )
}
function Choice({ values, ...rest }) {
  return (
    <Select {...rest}>
      {values.map((option) => (
        <option key={option}>{option}</option>
      ))}
    </Select>
  )
}
function Applicable({ rules: r }) {
  return (
    <Facts
      rows={[
        ['Application fee', money(r.fee)],
        ['Property clearance', r.bills],
        ['File clearance', r.file],
        ['Excess · per ' + r.unit, money(r.chargeRate)],
        ['Shortfall · per ' + r.unit, money(r.refundRate)],
      ]}
    />
  )
}
export function Settings({ ctx }) {
  const { policy: r } = ctx.v
  const [unit, change] = useState(r.unit)
  const save = (fields) =>
    ctx.save({
      op: 'configure',
      policy: fields.policy,
      rules: {
        unit,
        chargeRate: +fields.chargeRate,
        refundRate: +fields.refundRate,
        fee: +fields.fee,
        days: +fields.days,
        bills: fields.bills,
        file: fields.file,
        conditions: turn(fields.conditions),
        documents: turn(fields.documents),
      },
    })
  return (
    <Form onSave={save} label="Publish rules" cancel={ctx.close} busy={ctx.busy}>
      <h3>Fees &amp; clearance</h3>
      <div className="case-pair">
        <Amount label="Application fee (Rs)" name="fee" defaultValue={r.fee} />
        <Amount label="Days to pay" name="days" min={1} max={3650} defaultValue={r.days} />
      </div>
      <Choice label="Property bills" name="bills" values={propertyChecks} defaultValue={r.bills} />
      <Choice label="Linked booking file" name="file" values={fileChecks} defaultValue={r.file} />
      <small>Possession fees and excess area bills must always be paid before handover.</small>
      <h3>Area adjustments</h3>
      <Choice
        label="Unit of measurement"
        values={units}
        value={unit}
        onChange={(e) => change(e.target.value)}
      />
      <div className="case-pair">
        <Amount label={'Excess (Rs / ' + unit + ')'} name="chargeRate" defaultValue={r.chargeRate} />
        <Amount label={'Refund (Rs / ' + unit + ')'} name="refundRate" defaultValue={r.refundRate} />
      </div>
      <small>Set a rate to zero to waive that adjustment. Amounts round to the nearest rupee.</small>
      <h3>Requirements</h3>
      <small>Enter up to eight items per list, one per line.</small>
      <label className="field">
        Required documents
        <textarea
          name="documents"
          rows={3}
          defaultValue={r.documents.join('\n')}
          placeholder="Allotment letter"
        />
      </label>
      <label className="field">
        Clearance checklist
        <textarea name="conditions" rows={3} defaultValue={r.conditions.join('\n')} />
      </label>
      <Select label="Apply changes to" name="policy">
        <option value="future">New applications only</option>
        <option value="pending">New and open applications</option>
      </Select>
      <small>
        Updating open cases resets clearance. Issued bills and posted refunds stay unchanged. A new unit
        requires a new survey.
      </small>
    </Form>
  )
}
export function New({ ctx }) {
  const { v } = ctx,
    options = v.properties.filter((p) => v.available.includes(p.id))
  const linked = ctx.filter?.split('/')[1]
  const [property, select] = useState(
    options.find((p) => p.id === linked)?.id || (options.length === 1 && options[0].id) || '',
  )
  const [documents, setDocuments] = useState([])
  const owned = options.find((p) => p.id === property)
  const member = v.owners.find((m) => m.id === owned?.holder)
  const ref = v.allotments[property]
  const policy = v.policy
  if (!options.length)
    return (
      <div className="pad">
        <Note>
          No eligible properties. Check for an open possession application, completed handover or pending
          inheritance.
        </Note>
      </div>
    )
  return (
    <Form
      onSave={(fields) =>
        ctx.save({
          op: 'apply',
          property,
          documents,
          allotment: ref || fields.allotment,
          note: fields.note,
        })
      }
      busy={ctx.busy}
      cancel={ctx.close}
      label="Submit application"
    >
      <Select label="Allotted property" value={property} onChange={(e) => select(e.target.value)}>
        <option value="">Select a property</option>
        {options.map((p) => (
          <option key={p.id} value={p.id}>
            {p.reference} · {p.address}
          </option>
        ))}
      </Select>
      {owned && (
        <Facts
          rows={[
            [
              v.resident ? 'Property' : 'Registered owner',
              v.resident ? owned.address : member?.name || 'Owner on record',
            ],
            ['Registered size', owned.facts?.size || 'Unspecified'],
          ]}
        />
      )}
      {ref ? (
        <Note>Linked allotment letter · {ref}</Note>
      ) : (
        <Field
          label="Allotment reference"
          name="allotment"
          maxLength={80}
          hint="Enter the reference on the original letter."
        />
      )}
      <Field name="note" label="Note for the office (optional)" required={false} maxLength={250} />
      <Applicable rules={policy} />
      {policy.documents.length > 0 && <small>Required documents · {policy.documents.join(', ')}</small>}
      <Uploads labels={policy.documents} value={documents} onChange={setDocuments} />
    </Form>
  )
}
function Entry({ ctx, item, op, submit, children, values, disabled }) {
  return (
    <form
      className="case-box"
      style={{ minHeight: 0, gap: 14 }}
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        ctx.save({ op, id: item.id, ...Object.fromEntries(form), ...values?.(form) })
      }}
    >
      {children}
      <button type="submit" className="btn dark" disabled={ctx.busy || disabled}>
        {submit}
      </button>
    </form>
  )
}
function Schedule({ ctx, item }) {
  const a = item.data.appointment,
    p = ctx.v.properties.find((p) => p.id === item.property)
  return (
    <Entry ctx={ctx} item={item} op="schedule" submit={a ? 'Save appointment' : 'Schedule demarcation'}>
      <strong className="row">
        <CalendarDays size={18} />
        Demarcation appointment
      </strong>
      <div className="case-pair">
        <Field
          label="Date"
          type="date"
          name="date"
          min={ctx.v.day}
          defaultValue={a?.date >= ctx.v.day ? a.date : ctx.v.day}
        />
        <Field label="Time (PKT)" type="time" name="time" defaultValue={a?.time || '10:00'} />
      </div>
      <Field
        label="Meeting point"
        name="place"
        maxLength={140}
        defaultValue={(a?.place || p?.address || '').slice(0, 140)}
      />
    </Entry>
  )
}
function Survey({ ctx, item }) {
  const { rules: r, measurement: m, appointment, approved } = item.data
  const [a, allot] = useState(m?.allotted ?? ''),
    [b, measure] = useState(m?.measured ?? '')
  let preview, message
  if (a && b)
    try {
      preview = compareArea({ allotted: a, measured: b }, r)
    } catch (error) {
      message = error.message
    }
  return (
    <Entry ctx={ctx} item={item} op="measure" submit="Save measurements" disabled={!preview}>
      <strong className="row">
        <Ruler size={18} />
        Survey measurements
      </strong>
      <Field
        label="Survey date"
        type="date"
        name="date"
        min={appointment?.date || approved?.date}
        max={ctx.v.day}
        defaultValue={ctx.v.day}
      />
      <Field label="Surveyed by" name="surveyor" maxLength={90} defaultValue={m?.surveyor || ''} />
      <div className="case-pair">
        {[
          ['allotted', 'Allotted', a, allot],
          ['measured', 'Measured', b, measure],
        ].map(([field, label, value, fn]) => (
          <Field
            key={field}
            label={label + ' (' + r.unit + ')'}
            name={field}
            value={value}
            onChange={(e) => fn(e.target.value)}
            type="number"
            min="0.01"
            step="0.01"
            inputMode="decimal"
          />
        ))}
      </div>
      {preview ? (
        <Facts
          rows={[
            ['Difference', preview.difference + ' ' + r.unit],
            ['Rate per ' + r.unit, money(preview.rate)],
            ['Proposed adjustment', preview.amount ? preview.kind + ' · ' + money(preview.amount) : 'None'],
          ]}
        />
      ) : (
        <small>{message || 'Use the same unit for both areas.'}</small>
      )}
      {m && (
        <small>Saving new measurements will reset any previous adjustment approval and clearance.</small>
      )}
    </Entry>
  )
}
function StatusActions({ ctx, item }) {
  const { data: d, status: s } = item
  const { v } = ctx,
    r = v.rights,
    m = d.measurement,
    q = v.ready[item.id]
  const props = { ctx, item }
  const action = (op, label) => (
    <button
      type="button"
      className="btn dark"
      disabled={ctx.busy}
      onClick={() => ctx.save({ id: item.id, op })}
    >
      {label}
    </button>
  )
  if (item.closed_at || v.resident) return null
  if (s === 'Pending')
    return (
      <>
        {r.approve &&
          item.review?.approve !== false &&
          (q.missing.length ? (
            <Note>Add missing documents to continue.</Note>
          ) : d.rules.fee && !v.canBill && (!item.review || item.review.final) ? (
            <Note>The approving officer needs permission to issue the application bill.</Note>
          ) : (
            action('approve', item.review && !item.review.final ? 'Approve step' : 'Approve application')
          ))}
        {r.reject && item.review?.reject !== false && (
          <details>
            <summary>Reject application</summary>
            <Entry {...props} op="reject" submit="Reject application">
              <Field label="Reason" name="reason" maxLength={240} />
            </Entry>
          </details>
        )}
      </>
    )
  if (s === 'Adjustment review')
    return (
      <>
        {r.approve &&
          (v.adjustmentLimit >= m.amount ? (
            action('approveAdjustment', 'Approve ' + m.kind.toLowerCase())
          ) : (
            <Note>This adjustment exceeds your financial approval limit.</Note>
          ))}
        {r.reject && (
          <details>
            <summary>Request a new survey</summary>
            <Entry {...props} op="rejectAdjustment" submit="Return for revision">
              <Field name="reason" label="Reason" maxLength={200} />
            </Entry>
          </details>
        )}
      </>
    )
  if (s === 'Ready to post' && r.edit)
    return m.kind === 'Charge' ? (
      v.canBill ? (
        action('post', 'Post bill · ' + money(m.amount))
      ) : (
        <Note>Billing permission is required to post a charge.</Note>
      )
    ) : v.canRefund ? (
      <Entry {...props} op="post" submit="Record refund">
        <Note>
          Confirm the refund has been paid externally. This records an expense of {money(m.amount)}.
        </Note>
        <Choice values={['Bank', 'Cash']} name="account" label="Paid from" />
        <Field name="reference" label="Refund reference" maxLength={80} />
      </Entry>
    ) : (
      <Note>Accounting permission is required to post a refund.</Note>
    )
  if (s === 'Clearance' && r.approve)
    return (
      <Entry
        {...props}
        op="clear"
        submit="Confirm clearance"
        disabled={!q.clear}
        values={(f) => ({ conditions: f.getAll('conditions') })}
      >
        <strong className="row">
          <ClipboardCheck size={18} />
          Final checks
        </strong>
        {d.rules.conditions.map((value) => (
          <label key={value} className="row">
            <input type="checkbox" name="conditions" value={value} required />
            {value}
          </label>
        ))}
        {!q.clear && <small>Clear outstanding requirements before confirming.</small>}
      </Entry>
    )
  if (s === 'Ready for handover' && r.approve)
    return (
      <Entry
        {...props}
        op="handover"
        submit="Complete handover"
        disabled={!q.clear}
        values={(f) => ({ confirmed: f.has('confirmed') })}
      >
        <strong className="row">
          <KeyRound size={18} />
          Physical handover
        </strong>
        <Field
          label="Handover date"
          type="date"
          name="date"
          min={d.clearance?.date}
          max={v.day}
          defaultValue={v.day}
        />
        <Field
          label="Received by"
          name="recipient"
          maxLength={90}
          defaultValue={v.owners.find((o) => o.id === item.applicant)?.name}
        />
        <Field label="Signed handover record" name="reference" maxLength={80} />
        <label className="row">
          <input type="checkbox" name="confirmed" required />
          Physical handover has taken place.
        </label>
        {!q.clear && <small>New outstanding requirements prevent handover.</small>}
      </Entry>
    )
  return null
}
export function Detail({ ctx, item }) {
  const { data: d, status: s } = item,
    m = d.measurement,
    a = d.appointment
  const { v } = ctx,
    q = v.ready[item.id],
    editor = !v.resident && v.rights.edit && !item.closed_at
  const canSchedule = editor && v.appointments && ['Approved', 'Scheduled', 'Revision required'].includes(s)
  const survey = editor && d.approved && !d.posting && (!v.appointments || a) && (!a || a.date <= v.day)
  return (
    <div className="case-stack">
      <Facts rows={[['Allotment', d.allotment], ...(d.note ? [['Applicant note', d.note]] : [])]} />
      {d.reason && <Note>{d.reason}</Note>}
      {a && (
        <div className="case-box">
          <strong>Demarcation</strong>
          {date(a.date)} · {a.time} PKT<small>{a.place}</small>
        </div>
      )}
      {m && (
        <div className="case-box">
          <strong>Survey · {date(m.date)}</strong>
          <Facts
            rows={[
              ['Surveyor', m.surveyor],
              ['Allotted', m.allotted + ' ' + m.unit],
              ['Measured', m.measured + ' ' + m.unit],
              ['Difference', m.difference + ' ' + m.unit],
              ['Rate per ' + m.unit, money(m.rate)],
              ['Adjustment', m.amount ? m.kind + ' · ' + money(m.amount) : 'None'],
              ...(m.decision ? [['Decision', m.decision]] : []),
              ...(d.posting ? [['Posted', date(d.posting.date)]] : []),
            ]}
          />
          {m.note && <Note>{m.note}</Note>}
        </div>
      )}
      {d.previous?.length > 0 && (
        <details>
          <summary>Previous surveys · {d.previous.length}</summary>
          {d.previous.map((prior, i) => (
            <div className="case-box" key={i}>
              <strong>
                {date(prior.date)} · {prior.surveyor}
              </strong>
              <small>
                {prior.measured} {prior.unit} measured · {prior.allotted} {prior.unit} allotted
              </small>
              <small>
                {prior.kind} · {money(prior.amount)} at {money(prior.rate)} per {prior.unit} ·{' '}
                {prior.decision || 'Revised'}
              </small>
            </div>
          ))}
        </details>
      )}
      {d.handover && (
        <Facts
          rows={[
            ['Handed over', date(d.handover.date)],
            ['Received by', d.handover.recipient],
            ['Handover record', d.handover.reference],
          ]}
        />
      )}
      {q && (
        <div className="case-box">
          <strong>Clearance</strong>
          <Facts
            rows={[
              [d.rules.bills, money(q.property)],
              [d.rules.file, money(q.file)],
              ...(d.feeBill ? [['Fee balance', money(q.fee)]] : []),
              ...(d.posting?.bill ? [['Adjustment balance', money(q.adjustment)]] : []),
            ]}
          />
          {q.missing.length > 0 && <Note>Missing · {q.missing.join(', ')}</Note>}
          {q.clear ? (
            <small>Financial and document requirements met.</small>
          ) : (
            <small>Only verified payments reduce outstanding charges.</small>
          )}
          <details>
            <summary>Applicable rules</summary>
            <Applicable rules={d.rules} />
          </details>
        </div>
      )}
      {canSchedule &&
        (a ? (
          <details>
            <summary>Reschedule appointment</summary>
            <Schedule ctx={ctx} item={item} />
          </details>
        ) : (
          <Schedule ctx={ctx} item={item} />
        ))}
      {survey &&
        (!m || s === 'Revision required' ? (
          <Survey ctx={ctx} item={item} />
        ) : (
          <details>
            <summary>Revise measurements</summary>
            <Survey ctx={ctx} item={item} />
          </details>
        ))}
      <StatusActions ctx={ctx} item={item} />
    </div>
  )
}

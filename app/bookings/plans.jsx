import { useState } from 'react'
import { Archive, ArchiveRestore, ArrowUpRight, PenLine, Plus, RotateCcw } from 'lucide-react'
import { Field, Form } from '../kit'
import { scheduleFor, validateSchedule } from '../../lib/bookings/terms.mjs'
import { money, Select, Rupees, day, summary, State, Stats, Notice } from './common'

const initialTerms = { total: '', down: 0, count: 12, interval: 1, late: 0, grace: 0 }
const terms = (data) => Object.fromEntries(Object.keys(initialTerms).map((k) => [k, Number(data[k])]))
const trimSchedule = (rows) => rows.map(({ index, due, amount }) => ({ index, due, amount: +amount }))
export const titleFor = (i) => (i === 0 ? 'Down payment' : 'Installment ' + i)
export const flexible = (row, today) => row.index > 0 && row.due > today && !row.paid
const charge = (p) =>
  p.late
    ? money(p.late) +
      ' once per overdue installment after ' +
      p.grace +
      ' grace ' +
      (p.grace === 1 ? 'day' : 'days')
    : 'No late charges'
export function Holder({ members, label = 'File holder', ...props }) {
  return (
    <Select label={label} name="holder" {...props}>
      <option value="">Select a member</option>
      {members
        .filter((m) => m.status !== 'deceased')
        .map((m) => (
          <option key={m.id} value={m.id}>
            {m.login} · {m.name}
          </option>
        ))}
    </Select>
  )
}
function Terms({ plan, change }) {
  const input = (k) => ({
    value: plan[k],
    name: k,
    onChange: (e) => change({ ...plan, [k]: e.target.value }),
  })
  return (
    <div className="bk-fields">
      <Rupees label="Booking price" min={1} {...input('total')} />
      <Rupees label="Down payment" max={Math.max(0, +plan.total - +plan.count)} {...input('down')} />
      <Field type="number" inputMode="numeric" min="1" max="240" label="Installments" {...input('count')} />
      <Field
        type="number"
        inputMode="numeric"
        min="1"
        max="12"
        label="Interval in months"
        {...input('interval')}
      />
      <Rupees label="Late charge" {...input('late')} />
      <Field type="number" inputMode="numeric" min="0" max="365" label="Grace days" {...input('grace')} />
    </div>
  )
}
export function frequency({ count, interval }) {
  const n = +interval
  const period = n === 1 ? 'one month' : n + ' months'
  return +count === 1
    ? 'One installment after ' + period
    : count + ' installments · ' + (n === 1 ? 'Monthly' : 'Every ' + period)
}
function Sample({ p, today }) {
  const schedule = scheduleFor(terms(p), today)
  if (!schedule.length)
    return <small>Leave at least one rupee per installment after the down payment.</small>
  const installment = schedule.find((line) => line.index === 1)
  return (
    <div className="rg-result bk-sample">
      <h3>Example for {day(today)}</h3>
      <small>
        {money(p.down)} at booking · {frequency(p)}
      </small>
      <div className="between">
        <span>
          First installment<small>{day(installment.due)}</small>
        </span>
        <strong>{money(installment.amount)}</strong>
      </div>
      {+p.count > 1 && (
        <div className="between">
          <span>
            Last installment<small>{day(schedule.at(-1).due)}</small>
          </span>
          <strong>{money(schedule.at(-1).amount)}</strong>
        </div>
      )}
      <small>{charge(terms(p))}</small>
    </div>
  )
}
export function PlanDetail({ ctx, plan }) {
  const { rights, day } = ctx.v
  const restore = plan.archived
  const Icon = restore ? ArchiveRestore : Archive
  return (
    <div className="rg-detail bk-detail">
      {ctx.modal.notice && <Notice>{ctx.modal.notice}</Notice>}
      <div className="between">
        <h2>{plan.name}</h2>
        <State>{restore ? 'Archived' : 'Active'}</State>
      </div>
      <div className="row wrap">
        {!restore && rights.create && (
          <button className="btn dark" onClick={() => ctx.open('New booking', { plan })}>
            <Plus size={16} />
            New booking
          </button>
        )}
        {rights.plan && (
          <>
            {!restore && (
              <button className="btn" onClick={() => ctx.open('Edit plan', { plan })}>
                <PenLine size={15} />
                Edit plan
              </button>
            )}
            <button
              className="btn"
              onClick={() => ctx.open(restore ? 'Restore plan' : 'Archive plan', { plan })}
            >
              <Icon size={16} />
              {restore ? 'Restore' : 'Archive'}
            </button>
          </>
        )}
      </div>
      <Stats
        items={[
          ['Booking price', money(plan.total)],
          ['Down payment', money(plan.down)],
          ['Installments', plan.count],
          ['Bookings', ctx.v.files.filter((f) => f.planId === plan.id).length],
        ]}
      />
      <Sample p={plan} today={day} />
    </div>
  )
}
export function ArchivePlan({ ctx, plan }) {
  return (
    <Form
      {...ctx.form}
      label={ctx.modal.title}
      onSave={() => ctx.save({ op: 'archive', id: plan.id, archived: !plan.archived })}
    >
      <h3>{plan.name}</h3>
      <p>
        {plan.archived
          ? 'Make this plan available for new bookings again.'
          : 'Hide this plan from new bookings. Existing agreements and payments stay unchanged.'}
      </p>
    </Form>
  )
}
export function PlanForm({ ctx, plan }) {
  const [p, change] = useState(plan || initialTerms)
  return (
    <Form
      {...ctx.form}
      invalid={!scheduleFor(terms(p), ctx.v.day).length}
      label={plan ? 'Save changes' : 'Save plan'}
      onSave={({ name }) => ctx.save({ op: 'plan', id: plan?.id, name, ...terms(p) })}
    >
      <Field label="Plan name" name="name" defaultValue={plan?.name} maxLength={80} />
      <Terms plan={p} change={change} />
      <small>
        Enter whole rupees. A late charge applies once per overdue installment after the grace period. Set
        it to zero to disable it.
      </small>
      <Sample p={p} today={ctx.v.day} />
      {plan && <small>Changes only affect future bookings.</small>}
    </Form>
  )
}
function problem(p, booked, rows) {
  try {
    validateSchedule(terms(p), booked, trimSchedule(rows))
    return ''
  } catch (e) {
    return e.message
  }
}
function Schedule({ rows, change, p, booked, original, day: today, reset }) {
  const delta = +p.total - summary(rows, 'amount')
  const issue =
    problem(p, booked, rows) ||
    (original && rows.some((row, i) => flexible(original[i], today) && row.due <= today)
      ? 'Rescheduled dates must be after today.'
      : '')
  const set = (i, k, value) => change(rows.map((row, n) => (n === i ? { ...row, [k]: value } : row)))
  if (!rows.length) return <small>Enter valid booking terms to preview the schedule.</small>
  return (
    <div className="bk-stack">
      <div className="between wrap">
        <h3>Payment schedule</h3>
        <button type="button" className="bare" onClick={reset}>
          <RotateCcw size={14} />
          Reset schedule
        </button>
      </div>
      <small>
        {original
          ? 'Only unpaid future installments can change.'
          : 'Adjust the dates and amounts for this file. The total must equal the booking price.'}
      </small>
      <div className="bk-schedule">
        {rows.map((row, i) => {
          const locked = !row.index || (original && !flexible(original[i], today))
          return (
            <div key={row.index} className="bk-due">
              <strong>{row.index || 'Down'}</strong>
              {locked ? (
                <>
                  <span>{day(row.due)}</span>
                  <b>{money(row.amount)}</b>
                </>
              ) : (
                <>
                  <input
                    required
                    aria-label={titleFor(row.index) + ' due date'}
                    name={'due_' + row.index}
                    type="date"
                    min={original ? today : booked}
                    value={row.due}
                    onChange={(e) => set(i, 'due', e.target.value)}
                  />
                  <input
                    required
                    aria-label={titleFor(row.index) + ' amount'}
                    name={'amount_' + row.index}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    max={p.total}
                    value={row.amount}
                    onChange={(e) => set(i, 'amount', e.target.value)}
                  />
                </>
              )}
            </div>
          )
        })}
      </div>
      <div className="between wrap">
        <span>Scheduled total</span>
        <strong>{money(summary(rows, 'amount'))}</strong>
      </div>
      {issue && (
        <small role="alert" className="bk-late">
          {delta
            ? (delta > 0 ? 'Still to allocate ' : 'Reduce installments by ') + money(Math.abs(delta))
            : issue}
        </small>
      )}
    </div>
  )
}
export function ScheduleForm({ ctx, file, data }) {
  const original = trimSchedule(data.schedule)
  const [rows, change] = useState(original)
  const invalid =
    Boolean(problem(file.plan, file.booked, rows)) ||
    rows.some((r, i) => flexible(data.schedule[i], ctx.v.day) && r.due <= ctx.v.day)
  return (
    <Form
      {...ctx.form}
      label="Save schedule"
      invalid={invalid}
      onSave={() => ctx.save({ op: 'schedule', id: file.id, schedule: trimSchedule(rows) })}
    >
      <Stats
        items={[
          ['File', file.reference],
          ['Booking price', money(file.total)],
        ]}
      />
      <Schedule
        p={file.plan}
        booked={file.booked}
        rows={rows}
        original={data.schedule}
        change={change}
        reset={() => change(original)}
        day={ctx.v.day}
      />
    </Form>
  )
}
export function BookingForm({ ctx, initial, file, data }) {
  const { v } = ctx
  const plans = v.plans.filter((p) => !p.archived)
  const [id, select] = useState(
    initial?.id || (!v.templates.get(file?.planId)?.archived && file?.planId) || plans[0]?.id || '',
  )
  const [p, change] = useState(file?.plan || v.templates.get(id) || initialTerms)
  const [booked, date] = useState(file?.booked || v.day)
  const [custom, update] = useState(file ? trimSchedule(data.schedule) : null)
  if (!plans.length)
    return (
      <div className="rg-detail">
        <p>A current payment plan is required to submit a booking.</p>
        {v.rights.plan && (
          <button className="btn dark" onClick={() => ctx.open('New plan')}>
            New plan
          </button>
        )}
      </div>
    )
  if (!v.members.some((m) => m.status !== 'deceased'))
    return (
      <div className="rg-detail">
        <p>Approve a member before creating a booking.</p>
        {v.rights.membership && (
          <a className="btn" href="#membership">
            Membership <ArrowUpRight size={16} />
          </a>
        )}
      </div>
    )
  const rows = custom || scheduleFor(terms(p), booked)
  function selectPlan(e) {
    const next = e.target.value
    select(next)
    change(v.templates.get(next))
    update(null)
  }
  function submit(fields) {
    const { reference, category, size, holder } = fields
    ctx.save({
      op: 'book',
      id: file?.id,
      reference,
      category,
      size,
      holder,
      booked,
      planId: id,
      plan: terms(p),
      schedule: trimSchedule(rows),
    })
  }
  return (
    <Form
      {...ctx.form}
      label={file ? 'Resubmit application' : 'Submit application'}
      onSave={submit}
      invalid={!!problem(p, booked, rows)}
    >
      <div className="bk-fields">
        <Field
          label="File reference"
          name="reference"
          defaultValue={file?.reference}
          maxLength={48}
          readOnly={!!file}
        />
        <Field
          label="Booking date"
          name="booked"
          type="date"
          max={v.day}
          value={booked}
          onChange={(e) => {
            date(e.target.value)
            update(null)
          }}
        />
      </div>
      <Holder members={v.members} defaultValue={file?.holder || ''} />
      <div className="bk-fields">
        <Select name="category" label="Category" defaultValue={file?.category || v.categories[0]}>
          {v.categories.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </Select>
        <Field
          label="Plot size"
          name="size"
          placeholder="10 marla"
          defaultValue={file?.size}
          maxLength={60}
        />
      </div>
      <Select name="planId" label="Payment plan" value={id} onChange={selectPlan}>
        {plans.map((plan) => (
          <option key={plan.id} value={plan.id}>
            {plan.name} · {money(plan.total)}
          </option>
        ))}
      </Select>
      <small>
        Edit these terms for this booking only. Changing the plan, dates or amounts here recalculates the
        schedule below.
      </small>
      <Terms
        plan={p}
        change={(next) => {
          change(next)
          update(null)
        }}
      />
      <Schedule p={p} booked={booked} rows={rows} change={update} reset={() => update(null)} />
    </Form>
  )
}

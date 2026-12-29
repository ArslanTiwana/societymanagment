import { useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Eye, EyeOff } from 'lucide-react'
import { Field, Line, Form, Empty } from '../kit'
import { widgets, categories, types, kinds, accounts, stages } from '../../lib/dashboard/options.mjs'

function Select({ items, label, empty, ...props }) {
  return (
    <label className="field">
      {label}
      <select {...props}>
        {empty && <option value="">{empty}</option>}
        {items.map((i) => (
          <option key={i.id || i} value={i.id || i}>
            {i.name || i}
          </option>
        ))}
      </select>
    </label>
  )
}
function Check({ label, ...rest }) {
  return (
    <label className="choice">
      <input type="checkbox" {...rest} />
      {label}
    </label>
  )
}
function Customize({ ctx, form }) {
  const { view, save } = ctx
  const [order, set] = useState(view.layout.order),
    [hidden, hide] = useState(view.layout.hidden)
  const move = (from, to) => {
    if (!Number.isInteger(from) || from < 0 || from >= order.length || to < 0 || to >= order.length) return
    const copy = [...order]
    copy.splice(to, 0, copy.splice(from, 1)[0])
    set(copy)
  }
  return (
    <Form
      {...form}
      label="Save layout"
      onSave={() => save({ op: 'layout', version: view.layout.version, order, hidden })}
    >
      <p>Drag a row or use the arrows to move it. Your layout follows you across devices.</p>
      {order.map((key, i) => (
        <div
          key={key}
          className="row dash-reorder"
          draggable
          onDragStart={(e) => e.dataTransfer.setData('text/plain', String(i))}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            move(Number(e.dataTransfer.getData('text/plain')), i)
          }}
        >
          <GripVertical size={16} />
          <span className="grow">
            {widgets[key]}
            {hidden.includes(key) && <small>Hidden</small>}
          </span>
          <button
            type="button"
            className="ico"
            disabled={!i}
            aria-label={'Move up ' + widgets[key]}
            onClick={() => move(i, i - 1)}
          >
            <ArrowUp size={16} />
          </button>
          <button
            type="button"
            className="ico"
            disabled={i === order.length - 1}
            aria-label={'Move down ' + widgets[key]}
            onClick={() => move(i, i + 1)}
          >
            <ArrowDown size={16} />
          </button>
          <button
            type="button"
            className="ico"
            aria-label={(hidden.includes(key) ? 'Restore ' : 'Hide ') + widgets[key]}
            onClick={() => hide(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key])}
          >
            {hidden.includes(key) ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="bare"
        onClick={() => {
          set(view.allowed)
          hide([])
        }}
      >
        Restore default layout
      </button>
      <small>Critical alerts stay visible even if Alerts is hidden.</small>
    </Form>
  )
}
function Progress({ ctx, form }) {
  const init = ctx.view.infrastructure
  const [data, set] = useState(init.categories)
  const total = data.reduce((n, r) => n + (r.weight || 0), 0)
  function change(i, k, v) {
    set(data.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  }
  const quantity = (i, key, label, max, disabled = false) => (
    <Field
      name={key + i}
      type="number"
      label={label}
      min="0"
      max={max}
      step={key === 'weight' ? 1 : 'any'}
      disabled={disabled}
      required={key === 'weight'}
      value={data[i][key] ?? ''}
      onChange={(e) => change(i, key, e.target.value === '' ? null : +e.target.value)}
    />
  )
  return (
    <Form
      {...form}
      invalid={total !== 100}
      label="Save progress"
      onSave={() => ctx.save({ op: 'readings', categories: data, version: init.version })}
    >
      <p>
        Automatic progress uses completed units divided by planned units. Leave a reading blank if it is
        unknown.
      </p>
      {!init.weights && <small>Only the Society Super Admin can change weights.</small>}
      <strong className={'dash-weight ' + (total !== 100 ? 'red' : '')}>
        Total weight · {total}% of 100%
      </strong>
      {data.map((r, i) => (
        <div key={i} className="dash-fields">
          <h3>{categories[i]}</h3>
          {quantity(i, 'weight', 'Weight (%)', 100, !init.weights)}
          <Select
            label="Source"
            items={['Manual', 'Automatic']}
            value={r.mode}
            onChange={(e) => change(i, 'mode', e.target.value)}
          />
          {r.mode === 'Manual' ? (
            quantity(i, 'manual', 'Completion (%)', 100)
          ) : (
            <>
              {quantity(i, 'complete', 'Completed units')}
              {quantity(i, 'planned', 'Planned units')}
            </>
          )}
        </div>
      ))}
    </Form>
  )
}
function Property({ ctx, p, form }) {
  const f = p.facts,
    a = ctx.view.actions
  const [certificate, certify] = useState(!!f.certificate),
    [confirmed, confirm] = useState(!!f.confirmed),
    [awaiting, possession] = useState(!!f.awaiting)
  return (
    <Form
      {...form}
      invalid={!p.edit}
      label="Save property"
      onSave={(b) =>
        ctx.save({
          ...b,
          id: p.id,
          op: 'property',
          portions: +b.portions,
          occupied: b.occupied === '' ? null : +b.occupied,
          building: !!b.building,
          confirmed,
          certificate,
          awaiting,
        })
      }
    >
      <h3>{p.title}</h3>
      {p.access && (
        <a href={ctx.href('properties/' + p.id)} className="bare">
          Open property access ↗
        </a>
      )}
      <fieldset className="dash-fields" disabled={!p.edit}>
        <Select
          label="Category"
          name="type"
          required
          empty="Select"
          items={types}
          defaultValue={f.type || ''}
        />
        <Field label="Size" name="size" required={false} defaultValue={f.size} />
        {['Phase', 'Sector', 'Block'].map((k) => (
          <Field
            key={k}
            name={k.toLowerCase()}
            required={false}
            label={k}
            defaultValue={f[k.toLowerCase()]}
          />
        ))}
        <Field label="Portions" name="portions" type="number" min="1" defaultValue={f.portions || 1} />
        <Field
          label="Occupied portions"
          type="number"
          min="0"
          name="occupied"
          defaultValue={f.occupied}
          required={false}
        />
      </fieldset>
      <small>Use one portion for an undivided property. Leave occupancy blank if unknown.</small>
      <Check
        label="Under construction"
        name="building"
        disabled={!p.edit || confirmed || certificate}
        defaultChecked={f.building}
      />
      <Check
        label="Completion confirmed"
        disabled={!p.edit || !a.confirm}
        checked={confirmed}
        onChange={(e) => confirm(e.target.checked)}
      />
      <Check
        label="Completion certificate already issued"
        disabled={!p.edit || !a.certify}
        checked={certificate}
        onChange={(e) => certify(e.target.checked)}
      />
      <Check
        label="Awaiting possession"
        disabled={!p.edit || !a.possession}
        checked={awaiting}
        onChange={(e) => possession(e.target.checked)}
      />
    </Form>
  )
}
const Amount = ({ max = 2147483647 }) => (
  <Field label="Amount (PKR)" type="number" min="1" step="1" max={max} name="amount" />
)
function Entry({ ctx, form }) {
  const view = ctx.view
  const items = kinds.filter((k) => (k === 'Budget' ? view.actions.budget : view.actions.finance))
  const [kind, pick] = useState(items[0])
  return (
    <Form {...form} label="Add entry" onSave={(b) => ctx.save({ ...b, amount: +b.amount, op: 'entry' })}>
      <p>
        Record an effective-dated figure for financial reporting. Verified payments are included
        automatically.
      </p>
      <Select
        label="Entry type"
        name="kind"
        items={items}
        value={kind}
        onChange={(e) => pick(e.target.value)}
      />
      <Field label="Description" name="description" maxLength={120} />
      <Amount />
      <Field label="Effective date" type="date" name="date" max={view.day} defaultValue={view.day} />
      {!['Budget', 'Vendor invoice'].includes(kind) && (
        <Select name="account" label="Account" items={accounts} />
      )}
      {view.teams && (
        <Select name="department" label="Department" items={view.teams} empty="Society-wide" />
      )}
    </Form>
  )
}
export function Editor({ ctx, modal }) {
  const { view, save, busy, close } = ctx,
    p = modal.item
  const form = { busy, cancel: close }
  const [selected, set] = useState([])
  switch (modal.type) {
    case 'layout':
      return <Customize form={form} ctx={ctx} />
    case 'readings':
      return <Progress form={form} ctx={ctx} />
    case 'property':
      return <Property form={form} ctx={ctx} p={p} />
    case 'entry':
      return <Entry form={form} ctx={ctx} />
    case 'dates':
      return (
        <Form
          {...form}
          label="Apply dates"
          onSave={(b) => {
            ctx.filter({ ...b, range: 'Custom dates' })
            close()
          }}
        >
          <Field name="from" type="date" max={view.day} label="From" defaultValue={view.from} />
          <Field name="to" type="date" max={view.day} label="Through" defaultValue={view.to} />
          <small>
            Financial activity uses this period. Balances use the last selected day in Pakistan time. Work
            queues show the current status.
          </small>
        </Form>
      )
    case 'alert':
      return (
        <Form
          {...form}
          label="Publish alert"
          onSave={(b) => save({ ...b, op: 'alert', recipients: selected, critical: !!b.critical })}
        >
          <Field label="Headline" name="title" maxLength={80} />
          <Field label="Details" name="message" maxLength={240} />
          <Check name="critical" label="Critical · always show a banner" />
          <h3>Recipients</h3>
          <small>Leave all unchecked to reach all authorized work accounts in this society.</small>
          {[{ id: 'super', name: 'Society administration' }, ...view.audience].map((r) => (
            <Check
              key={r.id}
              label={r.name}
              checked={selected.includes(r.id)}
              onChange={(e) =>
                set(e.target.checked ? [...selected, r.id] : selected.filter((x) => x !== r.id))
              }
            />
          ))}
        </Form>
      )
    case 'bill':
      return (
        <div className="stack pad">
          <Line title={p.title} sub={p.sub}>
            {p.value}
          </Line>
          {p.collect && (
            <button className="btn dark" onClick={() => ctx.open('receipt', 'Record a payment', p)}>
              Record a payment
            </button>
          )}
          {p.manage && (
            <button className="btn" onClick={() => ctx.open('recovery', 'Update recovery status', p)}>
              Update recovery status
            </button>
          )}
        </div>
      )
    case 'receipt':
    case 'recovery': {
      const collect = modal.type === 'receipt'
      return (
        <Form
          {...form}
          label={collect ? 'Submit for verification' : 'Update status'}
          onSave={(b) => save({ ...b, id: p.id, op: modal.type, amount: +b.amount })}
        >
          <Line title={p.title} sub={p.sub}>
            {p.value}
          </Line>
          {collect ? (
            <>
              <Amount max={p.balance} />
              <Select label="Payment channel" items={accounts} name="channel" />
              <Field name="reference" label="Receipt or transfer reference" maxLength={80} />
            </>
          ) : (
            <Select items={stages} label="Stage" name="stage" defaultValue={p.stage} />
          )}
          <Field
            name="date"
            label={collect ? 'Actual payment date' : 'Effective date'}
            type="date"
            max={view.day}
            defaultValue={view.day}
          />
          {collect && <small>The payment stays out of collections until the office verifies it.</small>}
        </Form>
      )
    }
  }
}
export function Results({ ctx, items }) {
  return (
    <div>
      {items.map((r, i) => {
        const onClick = r.children
          ? () => ctx.open('group', r.title, r)
          : r.action
            ? () => ctx.open(r.action, r.title, r)
            : r.link
              ? () => location.assign(ctx.href(r.link))
              : null
        return (
          <div className="dash-match" key={i}>
            <Line title={r.title} sub={r.sub} onClick={onClick}>
              {r.value && <b>{r.value}</b>}
            </Line>
            {r.close && (
              <button
                className="bare"
                disabled={ctx.busy}
                onClick={() => ctx.save({ op: 'closeAlert', id: r.id })}
              >
                Dismiss alert
              </button>
            )}
          </div>
        )
      })}
      {!items.length && <Empty>No matching records.</Empty>}
    </div>
  )
}

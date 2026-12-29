import { useEffect, useState } from 'react'
import { ArrowUpRight, CalendarDays, FileText, LandPlot, ReceiptText, Repeat2 } from 'lucide-react'
import { Field, Form } from '../kit'
import { day, money, Notice, Rupees, Select, State, Stats } from './common'
import { flexible, frequency, Holder, titleFor } from './plans'

function Person({ ctx, id }) {
  const member = ctx.v.people.get(id)
  if (!member) return '—'
  const label = member.name + ' · ' + member.login
  return ctx.v.rights.membership ? (
    <a className="bare" href={'#membership/' + id}>
      {label}
      <ArrowUpRight size={14} />
    </a>
  ) : (
    label
  )
}
export function FileLabel({ ctx, file }) {
  return (
    <div className="bk-stack">
      <div className="between wrap">
        <h2>{file.reference}</h2>
        <State>{file.status}</State>
      </div>
      <small>
        {file.size} · {file.category} · {day(file.booked)}
      </small>
      <div>
        <Person ctx={ctx} id={file.holder} />
      </div>
    </div>
  )
}
function Collection({ file }) {
  const total = file.total + file.late
  return (
    <div className="bk-stack">
      <div className="between wrap">
        <strong>{money(file.paid)} paid</strong>
        <small>of {money(total)}</small>
      </div>
      <progress className="bk-progress" aria-label="Amount paid" value={file.paid} max={total} />
      <Stats
        items={[
          ['Balance', money(file.balance)],
          ['Due now', money(file.due)],
          ['Overdue', money(file.overdue)],
          ['Late charges', money(file.late)],
        ]}
      />
    </div>
  )
}
function Activity({ ctx, file, data, active }) {
  const { rights, day: today } = ctx.v
  const [tab, choose] = useState('Schedule')
  const editable = active && rights.edit && data.schedule.some((row) => flexible(row, today))
  return (
    <div className="bk-stack">
      {active && (
        <div className="rg-tabs">
          {['Schedule', 'Payments', 'Ownership'].map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => choose(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      {tab === 'Schedule' && (
        <>
          <div className="between wrap">
            <h3>Payment schedule</h3>
            {editable && (
              <button className="bare" onClick={() => ctx.open('Edit schedule', { file, data })}>
                <CalendarDays size={15} />
                Edit schedule
              </button>
            )}
          </div>
          <div className="bk-ledger">
            {data.schedule.map((row, i) => (
              <div key={row.index} className="bk-entry">
                <div>
                  <strong>{titleFor(row.index)}</strong>
                  <small>{day(row.due)}</small>
                  {data.original?.[i] &&
                    (data.original[i].due !== row.due || data.original[i].amount !== row.amount) && (
                      <small>
                        Originally {money(data.original[i].amount)} on {day(data.original[i].due)}
                      </small>
                    )}
                  {active && row.late > 0 && <small className="bk-late">Late fee {money(row.late)}</small>}
                </div>
                <div>
                  <strong>{money(row.amount)}</strong>
                  {active &&
                    (row.balance ? (
                      <>
                        <small className={today > row.due ? 'bk-late' : ''}>
                          {money(row.balance)} {today > row.due ? 'overdue' : 'left'}
                        </small>
                        {rights.pay && (
                          <button
                            className="bare"
                            onClick={() => ctx.open('Record payment', { file, data, index: row.index })}
                          >
                            Record payment
                          </button>
                        )}
                      </>
                    ) : (
                      <small>Paid in full</small>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === 'Payments' && (
        <>
          <h3>Payment history</h3>
          {!data.payments.length && <small>No payments recorded.</small>}
          {data.payments.map((p, i) => (
            <div key={i} className="bk-entry">
              <div>
                <strong>{p.reference}</strong>
                <small>
                  {titleFor(p.index)} · {p.channel}
                </small>
                <small>{ctx.v.people.get(p.payer)?.name}</small>
              </div>
              <div>
                <strong>{money(p.amount)}</strong>
                <small>{day(p.paidOn)}</small>
              </div>
            </div>
          ))}
        </>
      )}
      {tab === 'Ownership' && (
        <>
          <h3>Ownership history</h3>
          {data.history.map((h, i) => (
            <div key={i} className="bk-entry">
              <div>
                <Person ctx={ctx} id={h.holder} />
                <small>{h.reference || 'Original booking'}</small>
              </div>
              <small>{day(h.since)}</small>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
export function FileDetail({ ctx, file }) {
  const { api, v, open } = ctx
  const { rights } = v
  const [data, set] = useState(null),
    [error, fail] = useState(''),
    [retry, load] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    api(null, ctrl.signal, file.id)
      .then((r) => {
        if (!ctrl.signal.aborted) set(r)
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(e.message)
      })
    return () => ctrl.abort()
  }, [api, file.id, retry])
  const active = ['Booked', 'Allotted'].includes(file.status)
  const plan = file.plan
  const action = (title) => () => open(title, { file, data })
  const plot = data?.allotment
  return (
    <div className="rg-detail bk-detail">
      {ctx.modal.notice && <Notice>{ctx.modal.notice}</Notice>}
      <FileLabel ctx={ctx} file={file} />
      {file.reason && <div className="error">{file.reason}</div>}
      {error ? (
        <div role="alert" className="error">
          {error}{' '}
          <button
            className="bare"
            onClick={() => {
              fail('')
              load(retry + 1)
            }}
          >
            Retry
          </button>
        </div>
      ) : !data ? (
        <p role="status">Loading file history…</p>
      ) : (
        <>
          {file.review && (
            <small>
              Step {file.review.position} of {file.review.total} · {file.review.step}
            </small>
          )}
          <div className="row wrap">
            {file.status === 'Pending' && (
              <>
                {rights.approve && file.review?.approve !== false && (
                  <button className="btn dark" onClick={action('Approve booking')}>
                    Approve
                  </button>
                )}
                {rights.reject && file.review?.reject !== false && (
                  <button className="btn" onClick={action('Reject application')}>
                    Reject
                  </button>
                )}
              </>
            )}
            {file.status === 'Rejected' && rights.create && (
              <button className="btn dark" onClick={action('Revise application')}>
                Revise application
              </button>
            )}
            {active && rights.pay && file.balance > 0 && (
              <button className="btn dark" onClick={action('Record payment')}>
                <ReceiptText size={15} />
                Record payment
              </button>
            )}
            {file.status === 'Booked' && rights.transferCase && (
              <a className="btn" href={'#transfers/file/' + file.id}>
                <Repeat2 size={15} />
                Transfer file
              </a>
            )}
            {file.status === 'Booked' && rights.transfer && (
              <button className="btn" onClick={action('Transfer file')}>
                <Repeat2 size={15} />
                Transfer file
              </button>
            )}
            {file.status === 'Booked' && rights.allot && (
              <button className="btn" onClick={action('Allot plot')}>
                <LandPlot size={15} />
                Allot plot
              </button>
            )}
          </div>
          {plot && (
            <div className="rg-result">
              <div className="between wrap">
                <h3>{plot.plotReference}</h3>
                {rights.registry && (
                  <a className="bare" href={'#registry/' + file.property}>
                    Registry
                    <ArrowUpRight size={15} />
                  </a>
                )}
              </div>
              <small>{plot.address}</small>
              <small>
                {plot.method} · {day(plot.allotted)} · {plot.decision}
              </small>
              <button className="bare" onClick={action('Allotment letter')}>
                <FileText size={15} />
                Allotment letter
              </button>
            </div>
          )}
          {active && <Collection file={file} />}
          <div className="bk-stack">
            <h3>{plan.name || v.templates.get(file.planId)?.name || 'Payment plan'}</h3>
            <small>
              {money(file.total)} · {money(plan.down)} down · {frequency(plan)}
            </small>
            <small>
              {plan.late
                ? money(plan.late) +
                  ' per overdue installment after ' +
                  plan.grace +
                  ' grace ' +
                  (plan.grace === 1 ? 'day' : 'days')
                : 'No late charges'}
            </small>
          </div>
          <Activity ctx={ctx} file={file} data={data} active={active} />
        </>
      )}
    </div>
  )
}
export function Decision({ ctx, file }) {
  const approve = ctx.modal.title === 'Approve booking'
  const step = approve && file.review?.final === false
  return (
    <Form
      {...ctx.form}
      label={step ? 'Approve step' : ctx.modal.title}
      onSave={({ reason }) => ctx.save({ op: approve ? 'approve' : 'reject', id: file.id, reason })}
    >
      <FileLabel ctx={ctx} file={file} />
      <Stats
        items={[
          ['Booking price', money(file.total)],
          ['Down payment', money(file.plan.down)],
        ]}
      />
      {step ? (
        <p>Complete the {file.review.step} review. The booking will activate on final approval.</p>
      ) : approve ? (
        <p>
          Activate this booking and its installment schedule. The file will be available for payments,
          transfer and allotment.
        </p>
      ) : (
        <Field label="Reason for rejection (optional)" required={false} name="reason" maxLength={300} />
      )}
    </Form>
  )
}
export function Payment({ ctx, file, data }) {
  const unpaid = data.schedule.filter((r) => r.balance > 0)
  const [index, select] = useState(ctx.modal.index ?? unpaid[0].index),
    [paidOn, date] = useState(ctx.v.day)
  const row = unpaid.find((r) => r.index === index)
  const payer = data.history.findLast((h) => h.since <= paidOn)?.holder || file.holder
  const expiry = Date.parse(row.due) + file.plan.grace * 86400000
  const inGrace = Date.parse(paidOn) <= expiry
  const earlyPaid = data.payments.reduce(
    (total, item) =>
      item.index === row.index && Date.parse(item.paidOn) <= expiry ? total + item.amount : total,
    0,
  )
  const max = Math.min(2147483647, row.balance, inGrace ? row.amount - earlyPaid : row.balance)
  return (
    <Form
      {...ctx.form}
      label="Record payment"
      onSave={({ amount, channel, reference }) =>
        ctx.save({ op: 'pay', id: file.id, index, paidOn, payer, amount: +amount, channel, reference })
      }
    >
      <FileLabel ctx={ctx} file={file} />
      <Select label="Installment" value={index} onChange={(e) => select(+e.target.value)}>
        {unpaid.map((r) => (
          <option key={r.index} value={r.index}>
            {titleFor(r.index)} · {day(r.due)}
          </option>
        ))}
      </Select>
      <Stats
        items={[
          ['Principal', money(row.amount)],
          ['Late charge', money(row.late)],
          ['Already paid', money(row.paid)],
          ['Balance', money(row.balance)],
        ]}
      />
      <div className="bk-fields">
        <Rupees
          key={index + '-' + max}
          min={1}
          label="Amount paid"
          name="amount"
          max={max}
          defaultValue={max}
        />
        <Field
          label="Payment date"
          type="date"
          min={file.booked}
          max={ctx.v.day}
          value={paidOn}
          onChange={(e) => date(e.target.value)}
        />
      </div>
      <small>Paid by {ctx.v.people.get(payer)?.name} · File holder on the payment date</small>
      <Select label="Payment method" name="channel">
        {['Cash', 'Cheque', 'Bank', 'Wallet'].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </Select>
      <Field label="Receipt or transaction reference" name="reference" maxLength={48} />
      {row.late > 0 && inGrace && (
        <small>
          The payment predates the late charge. The balance will be recalculated after recording it.
        </small>
      )}
      <small>Confirm the funds were received before recording this payment.</small>
    </Form>
  )
}
export function Transfer({ ctx, file, data }) {
  const earliest = [file.booked, ...data.history.map((h) => h.since), ...data.payments.map((p) => p.paidOn)]
    .sort()
    .at(-1)
  return (
    <Form
      {...ctx.form}
      label="Transfer file"
      onSave={({ holder, since, reference }) =>
        ctx.save({ op: 'transfer', id: file.id, holder, since, reference })
      }
    >
      <FileLabel ctx={ctx} file={file} />
      <Stats
        items={[
          ['Paid', money(file.paid)],
          ['Balance', money(file.balance)],
        ]}
      />
      <Holder label="New file holder" members={ctx.v.members.filter((m) => m.id !== file.holder)} />
      <Field
        label="Transfer date"
        type="date"
        name="since"
        min={earliest}
        max={ctx.v.day}
        defaultValue={ctx.v.day}
      />
      <Field label="Transfer reference" name="reference" maxLength={48} />
      <small>
        The file retains its reference, payment history and schedule. The new holder assumes the outstanding
        balance.
      </small>
    </Form>
  )
}

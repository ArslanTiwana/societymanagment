'use client'
import { useState } from 'react'
import { Plus, Trash2, ArrowUpRight } from 'lucide-react'
import { Field, Form, date } from '../kit'
import { Select, Facts, Note, Uploads } from '../cases/shared'
import { money, Rupees } from '../bookings/common'
import { kinds, allocate, memberName, pct, rulesFor } from '../../lib/transfers/title.mjs'
import './style.css'

function Ownership({ title, names, label }) {
  return (
    <div className="tx-title">
      <strong>{label}</strong>
      {Object.entries(title.shares).map(([id, value]) => (
        <div key={id} className="between">
          <span>
            {names[id]}
            {title.holder === id && <small>Primary holder</small>}
          </span>
          <b>{pct(value)}</b>
        </div>
      ))}
    </div>
  )
}
function Parties({ ctx, kind, target, save, item }) {
  const file = kind === 'File',
    inherit = kind === 'Inheritance',
    sale = kind === 'Sale'
  const title = { holder: target.holder, shares: file ? { [target.holder]: 10000 } : target.shares }
  const people = new Map(ctx.v.owners.map((p) => [p.id, p]))
  const names = Object.fromEntries(ctx.v.owners.map((p) => [p.id, memberName(p)]))
  const options = Object.keys(title.shares).filter(
    (id) => inherit === (people.get(id)?.status === 'deceased'),
  )
  const [from, pick] = useState(
    sale || file ? target.holder : options.includes(target.holder) ? target.holder : options[0],
  )
  const [primary, setPrimary] = useState('')
  const [rows, set] = useState([
    { id: '', share: kind === 'Partial' ? '' : (title.shares[from] || 10000) / 100 },
  ])
  const assign = (i, data) => set(rows.map((row, j) => (i === j ? { ...row, ...data } : row)))
  const recipients = rows.map((r) => ({
    id: r.id,
    share: /^(?:\d{1,3}|\d{0,3}\.\d{1,2})$/.test(String(r.share)) ? Math.round(r.share * 100) : null,
  }))
  let result, problem
  try {
    result = allocate(title, kind, from, recipients)
  } catch (e) {
    problem = e.message
  }
  const selected = result ? Object.keys(result).filter((id) => people.get(id)?.status !== 'deceased') : []
  const holder = selected.length === 1 ? selected[0] : selected.includes(primary) ? primary : ''
  const available = ctx.v.owners.filter(
    (p) => p.status !== 'deceased' && (sale ? !title.shares[p.id] : p.id !== from),
  )
  if (!options.length || (!inherit && options.length !== Object.keys(title.shares).length))
    return (
      <Note>
        {inherit ? 'Record the owner’s death under Accounts first.' : 'Resolve pending inheritance first.'}
      </Note>
    )
  return (
    <>
      <Ownership title={title} names={names} label="Current ownership" />
      {!(file || sale) && (
        <Select
          label={inherit ? 'Deceased member' : 'Transferring owner'}
          value={from}
          onChange={(e) => {
            pick(e.target.value)
            set([{ id: '', share: kind === 'Partial' ? '' : title.shares[e.target.value] / 100 }])
            setPrimary('')
          }}
        >
          {options.map((id) => (
            <option key={id} value={id}>
              {names[id]} · {pct(title.shares[id])}
            </option>
          ))}
        </Select>
      )}
      <div className="case-box">
        <strong>{inherit ? 'Verified heirs' : file ? 'Incoming holder' : 'New interests'}</strong>
        {!file && (
          <small>
            {sale
              ? 'Distribute the full title.'
              : inherit
                ? 'Allocate the deceased member’s ' +
                  pct(title.shares[from]) +
                  ' using the succession documents.'
                : 'Distribute up to ' + pct(title.shares[from]) + '.'}{' '}
            Each share is a percentage of the entire property.
          </small>
        )}
        {rows.map((r, i) => (
          <div className={'tx-recipient ' + (file ? 'tx-file' : '')} key={i}>
            <Select
              label={(inherit ? 'Heir' : 'Member') + ' ' + (i + 1)}
              name={'recipient' + i}
              value={r.id}
              onChange={(e) => assign(i, { id: e.target.value })}
            >
              <option value="">Select member</option>
              {available
                .filter((p) => p.id === r.id || !rows.some((x) => x.id === p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {memberName(p)}
                  </option>
                ))}
            </Select>
            {!file && (
              <Field
                label="Share %"
                name={'share' + i}
                type="number"
                min="0.01"
                max="100"
                step="0.01"
                value={r.share}
                onChange={(e) => assign(i, { share: e.target.value })}
              />
            )}
            {rows.length > 1 && (
              <button
                type="button"
                aria-label={'Remove recipient ' + (i + 1)}
                className="ico outline"
                onClick={() => set(rows.filter((_, j) => i !== j))}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        ))}
        {!file && rows.length < available.length && (
          <button type="button" className="bare" onClick={() => set([...rows, { id: '', share: '' }])}>
            <Plus size={14} />
            Add {inherit ? 'heir' : 'recipient'}
          </button>
        )}
        {problem && rows.every((r) => r.id && r.share) && <small role="alert">{problem}</small>}
      </div>
      {selected.length > 1 && (
        <Select
          label="Primary owner after transfer"
          value={holder}
          onChange={(e) => setPrimary(e.target.value)}
        >
          <option value="">Select primary owner</option>
          {selected.map((id) => (
            <option key={id} value={id}>
              {names[id]}
            </option>
          ))}
        </Select>
      )}
      {result && holder && (
        <Ownership title={{ holder, shares: result }} names={names} label="Resulting ownership" />
      )}
      <button
        className="btn dark"
        type="button"
        disabled={!!problem || !holder || ctx.busy}
        onClick={() => save({ from, recipients, holder })}
      >
        {item ? 'Record parties' : 'Submit application'}
      </button>
    </>
  )
}

export function New({ ctx }) {
  const { v } = ctx
  const [mode, id] = (ctx.filter || '').split('/')
  const inherited = v.properties.find((p) => p.id === id)?.inheritance
  const [kind, change] = useState(
    mode === 'file' || !v.canProperty ? 'File' : inherited && !v.resident ? 'Inheritance' : 'Sale',
  )
  const [selected, choose] = useState(id || '')
  const [docs, upload] = useState([])
  const [proposal, describe] = useState('')
  const file = kind === 'File'
  if (!v.canProperty && !v.canFile)
    return (
      <div className="tx-new">
        <Note>Access to membership and the relevant property or booking register is required.</Note>
      </div>
    )
  const choices = (file ? v.files : v.properties).filter(
    (p) =>
      file ||
      v.resident ||
      (kind === 'Inheritance') ===
        Object.keys(p.shares).some((id) => v.owners.some((o) => o.id === id && o.status === 'deceased')),
  )
  const target = choices.find((p) => p.id === selected)
  const rules = rulesFor(v.config, kind)
  const submit = (fields) =>
    ctx.save({
      op: 'apply',
      kind,
      ...(file ? { file: selected } : { property: selected }),
      documents: docs,
      ...fields,
    })
  return (
    <div className="tx-new case-stack">
      <Select
        label="Transfer type"
        name="kind"
        value={kind}
        onChange={(e) => {
          change(e.target.value)
          choose('')
          upload([])
          describe('')
        }}
      >
        {kinds
          .filter(
            (k) =>
              (!v.resident || k !== 'Inheritance') &&
              (k === 'File' ? v.canFile !== false : v.canProperty !== false),
          )
          .map((k) => (
            <option key={k} value={k}>
              {k === 'Partial' ? 'Partial transfer' : k === 'File' ? 'File transfer' : k}
            </option>
          ))}
      </Select>
      {choices.length ? (
        <Select
          label={file ? 'Booking file' : 'Property'}
          name="title"
          value={selected}
          onChange={(e) => {
            choose(e.target.value)
            upload([])
            describe('')
          }}
        >
          <option value="">Select {file ? 'file' : 'property'}</option>
          {choices.map((p) => (
            <option value={p.id} key={p.id}>
              {file ? p.reference + ' · ' + p.size : p.address.split(' · ').at(-1) + ' · ' + p.reference}
            </option>
          ))}
        </Select>
      ) : (
        <Note>
          {kind === 'Inheritance'
            ? 'No recorded inheritance. Record the owner’s death in Accounts to begin.'
            : 'No eligible records available.'}
        </Note>
      )}
      {target && (
        <>
          <small>{file ? target.category + ' · ' + target.size : target.address}</small>
          <Note>
            {rules.documents.join(' · ')}
            <br />
            Transfer fee {money(rules.fee)}
            {kind !== 'Inheritance' ? ' · NDC required' : ''}
          </Note>
          <Uploads labels={rules.documents} value={docs} onChange={upload} />
          {v.resident ? (
            <>
              <Field
                label="Proposed recipients and shares"
                value={proposal}
                maxLength={360}
                onChange={(e) => describe(e.target.value)}
                hint="Include recipient names, membership numbers and applicable percentages. The office will verify the parties."
              />
              <button
                className="btn dark"
                disabled={ctx.busy || !proposal.trim()}
                onClick={() => submit({ proposal })}
              >
                Submit application
              </button>
            </>
          ) : (
            <Parties ctx={ctx} kind={kind} target={target} key={kind + selected} save={submit} />
          )}
        </>
      )}
    </div>
  )
}

function Verify({ ctx, item }) {
  const { data: d } = item
  const { documents, fee } = d.rules
  const delta = fee - (d.fee?.amount || 0)
  const [checked, set] = useState([])
  const missing = documents.some((label) => !item.documents.some((x) => x.label === label))
  return (
    <form
      className="case-box"
      onSubmit={(e) => {
        e.preventDefault()
        const values = Object.fromEntries(new FormData(e.currentTarget))
        ctx.save({
          ...values,
          op: 'verify',
          id: item.id,
          verified: !!values.verified,
          checked,
          originals: !!values.originals,
        })
      }}
    >
      <strong>Document verification</strong>
      {documents.map((label) => (
        <label key={label} className="row">
          <input
            type="checkbox"
            required
            checked={checked.includes(label)}
            onChange={(e) =>
              set(e.target.checked ? [...checked, label] : checked.filter((x) => x !== label))
            }
          />
          {label}
        </label>
      ))}
      {missing && (
        <label className="row">
          <input type="checkbox" required name="originals" />I checked the originals for every missing
          upload.
        </label>
      )}
      <Field
        label={d.kind === 'Inheritance' ? 'Succession reference' : 'Document reference'}
        name="deed"
        maxLength={100}
      />
      {delta !== 0 && (
        <>
          <strong>
            {delta > 0 ? 'Receive' : 'Refund'} {money(Math.abs(delta))}
          </strong>
          <Field label={delta > 0 ? 'Fee receipt' : 'Refund reference'} name="receipt" maxLength={70} />
          <Field label="Payment date" name="paidOn" defaultValue={ctx.v.day} max={ctx.v.day} type="date" />
        </>
      )}
      <label className="row">
        <input type="checkbox" required name="verified" />
        {d.kind === 'Inheritance'
          ? 'I verified every heir and share against the succession documents.'
          : 'I verified the parties and their shares.'}
      </label>
      <button className="btn dark" disabled={ctx.busy}>
        Verify documents
      </button>
    </form>
  )
}
function Ndc({ ctx, item }) {
  const list = ctx.v.ndcs.filter((x) => x.transfer === item.id)
  const [change, choose] = useState(false)
  const current = list.find((x) => x.id === item.data.ndc)
  const renew = item.status !== 'Appointment' && !change
  const slot = item.data.appointment
  if (!ctx.v.canNdc) return <Note>Certificates access is required to check the NDC.</Note>
  if (!list.length && !ctx.v.requestNdc)
    return <Note>Ask the certificates office to issue an NDC for this transfer.</Note>
  if (!list.length)
    return (
      <div className="case-box">
        <strong>{item.data.ndc ? 'Replace the invalid NDC' : 'No Dues Certificate required'}</strong>
        <small>Request a certificate linked to this transfer, then return here once issued.</small>
        <a className="bare" href={'#certificates/new/' + item.id}>
          Request NDC <ArrowUpRight size={14} />
        </a>
      </div>
    )
  if (!ctx.v.rights.edit) return null
  if (renew && current)
    return item.status === 'Approval' && (item.review?.position || 1) === 1 ? (
      <button className="bare" onClick={() => choose(true)}>
        Reschedule appointment
      </button>
    ) : null
  return (
    <form
      className="case-box"
      onSubmit={(e) => {
        e.preventDefault()
        ctx.save({
          op: renew ? 'renew' : 'schedule',
          id: item.id,
          ...Object.fromEntries(new FormData(e.currentTarget)),
        })
      }}
    >
      <Select label="No Dues Certificate" name="ndc" defaultValue={current?.id || list[0].id}>
        {list.map((o) => (
          <option key={o.id} value={o.id}>
            {o.reference} · Expires {date(o.expires)}
          </option>
        ))}
      </Select>
      {!renew && (
        <>
          <div className="case-pair">
            <Field
              label="Appointment date"
              name="day"
              type="date"
              min={ctx.v.day}
              defaultValue={slot?.day >= ctx.v.day ? slot.day : ctx.v.day}
            />
            <Field label="Time (PKT)" name="time" type="time" defaultValue={slot?.time} />
          </div>
          <Field
            label="Location"
            name="location"
            defaultValue={slot?.location || ctx.v.profile.address}
            maxLength={100}
          />
        </>
      )}
      <button className="btn dark" disabled={ctx.busy}>
        {renew ? 'Update NDC' : 'Schedule appointment'}
      </button>
      {change && (
        <button type="button" className="bare" onClick={() => choose(false)}>
          Keep appointment
        </button>
      )}
    </form>
  )
}
export function Detail({ ctx, item }) {
  const { v, busy, save } = ctx
  const { status, id, data: d } = item
  const target = (item.file_id ? v.files : v.properties).find(
    (p) => p.id === (item.file_id || item.property),
  )
  const [reject, set] = useState(false)
  const [confirm, check] = useState(false)
  const slot = d.appointment
  const register = item.file_id ? v.registerFile : v.registerProperty
  const valid = d.kind === 'Inheritance' || v.ndcs?.some((n) => n.id === d.ndc)
  return (
    <div className="case-stack tx-body">
      {d.proposal && <Note>{d.proposal}</Note>}
      {d.before && (
        <>
          <Ownership title={d.before} names={d.names} label="Current at application" />
          <Ownership
            title={d.after}
            names={d.names}
            label={item.issued ? 'Registered ownership' : 'Proposed ownership'}
          />
        </>
      )}
      <Facts
        rows={[
          ['Fee', money(d.rules.fee)],
          ...(d.fee?.entries || []).map((r, i) => [
            (r.amount < 0 ? 'Refund ' : 'Receipt ') + (i + 1),
            r.reference + ' · ' + money(Math.abs(r.amount)),
          ]),
          ...(d.deed ? [['Documents', d.deed]] : []),
          ...(d.ndcRef ? [['NDC', d.ndcRef]] : []),
          ...(slot
            ? [
                ['Appointment', date(slot.day) + ' · ' + slot.time + ' PKT'],
                ['Location', slot.location],
              ]
            : []),
        ]}
      />
      {d.reason && <Note>{d.reason}</Note>}
      {!v.resident && !item.closed_at && (
        <>
          {status === 'Parties' && v.rights.edit && target && (
            <Parties
              ctx={ctx}
              item={item}
              kind={d.kind}
              target={target}
              save={(fields) => save({ op: 'parties', id, ...fields })}
            />
          )}
          {status === 'Verification' && v.rights.edit && <Verify ctx={ctx} item={item} />}
          {d.kind !== 'Inheritance' && ['Appointment', 'Approval', 'Approved'].includes(status) && (
            <Ndc ctx={ctx} item={item} />
          )}
          {status === 'Approval' && valid && v.rights.approve && item.review?.approve !== false && (
            <button className="btn dark" disabled={busy} onClick={() => save({ op: 'approve', id })}>
              Approve transfer
            </button>
          )}
          {status === 'Approved' && valid && v.rights.approve && !register && (
            <Note>
              Registration requires an officer with permission to edit the{' '}
              {item.file_id ? 'booking file' : 'ownership record'}.
            </Note>
          )}
          {status === 'Approved' && valid && v.rights.approve && register && (
            <div className="case-box">
              {d.kind === 'Sale' && (
                <Note>
                  The seller’s family access will end. Pending property applications will follow the buyer.
                  Future personal bookings will be cancelled under the refund policy.
                </Note>
              )}
              <label className="row">
                <input type="checkbox" checked={confirm} onChange={(e) => check(e.target.checked)} />I
                confirm the signed documents and final shares.
              </label>
              <button
                className="btn dark"
                disabled={busy || !confirm}
                onClick={() => save({ op: 'complete', id, confirmed: true })}
              >
                Complete transfer
              </button>
            </div>
          )}
          {v.rights.reject &&
            item.review?.reject !== false &&
            (reject ? (
              <form
                className="case-box"
                onSubmit={(e) => {
                  e.preventDefault()
                  save({ op: 'reject', id, reason: new FormData(e.currentTarget).get('reason') })
                }}
              >
                <Field label="Reason for rejection" name="reason" maxLength={200} />
                <div className="row wrap">
                  <button className="btn warn" disabled={busy}>
                    Confirm rejection
                  </button>
                  <button className="bare" type="button" onClick={() => set(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button className="bare" onClick={() => set(true)}>
                Reject application
              </button>
            ))}
        </>
      )}
    </div>
  )
}
export function Settings({ ctx }) {
  return (
    <Form
      busy={ctx.busy}
      cancel={ctx.close}
      label="Save rules"
      onSave={(v) =>
        ctx.save({
          op: 'configure',
          pending: v.pending === 'all',
          rules: Object.fromEntries(
            kinds.map((k) => [
              k,
              {
                fee: +v[k],
                documents: v[k + 'Docs']
                  .split('\n')
                  .map((x) => x.trim())
                  .filter(Boolean),
              },
            ]),
          ),
        })
      }
    >
      {kinds.map((kind) => {
        const r = rulesFor(ctx.v.config, kind)
        return (
          <div key={kind} className="case-box">
            <strong>{kind}</strong>
            <Rupees label="Transfer fee" name={kind} defaultValue={r.fee} />
            <label className="field">
              Required documents
              <textarea name={kind + 'Docs'} required rows={3} defaultValue={r.documents.join('\n')} />
              <small>One document per line</small>
            </label>
          </div>
        )
      })}
      <Select label="Apply changes to" name="pending">
        <option value="new">New applications</option>
        <option value="all">New and open applications</option>
      </Select>
      <small>
        Changing rules on open cases restarts verification. Existing receipts are preserved and the
        difference will be reconciled.
      </small>
    </Form>
  )
}

import { useState } from 'react'
import { CheckCircle2, Plus } from 'lucide-react'
import { Form, Field, date, Tag } from '../kit'
import { Select, Facts, Note, Uploads } from '../cases/shared'
import { names, money, descriptions, expired, checkedDocuments } from '../../lib/certificates/catalog.mjs'
import { levels } from '../../lib/org/options.mjs'

const properties = (v) => new Map(v.properties.map((p) => [p.id, p]))
const label = (p) => (p.address ? p.reference + ' · ' + p.address : p.reference)
const steps = (r) => (r.steps.length ? r.steps.join(' → ') : 'Society approval workflow')
function Requirements({ rules }) {
  return (
    <Facts
      rows={[
        ['Fee', rules.fee ? money(rules.fee) : 'No fee'],
        ['Validity', rules.days + ' days'],
        ['Clearances', rules.departments.join(', ') || 'None'],
        ['Review', steps(rules)],
      ]}
    />
  )
}
export function New({ ctx }) {
  const { v } = ctx
  const active = v.types.filter((t) => t.active)
  const prefill = ctx.filter?.split('/')[1]
  const [type, setType] = useState(prefill ? 'NDC' : active[0]?.id),
    [target, select] = useState(''),
    [link, setLink] = useState(prefill || ''),
    [docs, upload] = useState([])
  const transfer = v.transfers.find((t) => t.id === link)
  const chosen = transfer?.property || transfer?.file_id || target
  const file = v.files.find((p) => p.id === chosen)
  const p = properties(v).get(chosen)
  const rule = active.find((r) => r.id === type)
  const allowed = v.properties.filter(
    (p) => type !== 'possession' || v.handovers.some((h) => h.property === p.id),
  )
  if (!rule)
    return <Note>No certificate types are available for this account. Contact the society office.</Note>
  const missing = rule.documents.filter((d) => !docs.some((f) => f.label === d))
  return (
    <Form
      busy={ctx.busy}
      cancel={ctx.close}
      label="Submit application"
      invalid={!chosen || missing.length > 0}
      onSave={({ purpose, applicant }) =>
        ctx.save({
          op: 'apply',
          type,
          transfer: link || null,
          property: p?.id,
          file: file?.id,
          purpose,
          applicant,
          documents: docs,
        })
      }
    >
      <Select
        label="Certificate type"
        value={type}
        onChange={(e) => {
          setType(e.target.value)
          select('')
          setLink('')
          upload([])
        }}
      >
        {active.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </Select>
      {descriptions[type] && <small>{descriptions[type]}</small>}
      {type === 'NDC' && (!!v.transfers.length || link) && (
        <Select
          label="Linked transfer"
          required={false}
          value={link}
          onChange={(e) => {
            setLink(e.target.value)
            select('')
          }}
        >
          <option value="">No linked transfer</option>
          {v.transfers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.reference} ·{' '}
              {properties(v).get(t.property)?.reference ||
                v.files.find((f) => f.id === t.file_id)?.reference}
            </option>
          ))}
        </Select>
      )}
      {link && !transfer ? (
        <Note>This transfer is unavailable. Choose another application.</Note>
      ) : transfer ? (
        <Note>
          {p ? label(p) : file?.reference} · Transfer {transfer.reference}
        </Note>
      ) : (
        <>
          <Select
            label={type === 'NDC' ? 'Property or file' : 'Property'}
            value={target}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Choose a record</option>
            {allowed.map((p) => (
              <option key={p.id} value={p.id}>
                {label(p)}
              </option>
            ))}
            {type === 'NDC' &&
              v.files.map((f) => (
                <option key={f.id} value={f.id}>
                  Booking file · {f.reference}
                </option>
              ))}
          </Select>
          {type === 'possession' && !allowed.length && (
            <Note>No completed handover is available. Complete possession first.</Note>
          )}
        </>
      )}
      {p && type === 'residence' && !v.resident && (
        <Select key={p.id} label="Resident" name="applicant">
          <option value={p.holder}>{v.owners.find((o) => o.id === p.holder)?.name} · Owner</option>
          {v.residents
            .filter((r) => r.property === p.id)
            .map((r) => (
              <option key={r.person} value={r.person}>
                {r.name} · {r.portion || 'Household'}
              </option>
            ))}
        </Select>
      )}
      <Field
        label={type === 'NOC' ? 'Purpose' : 'Purpose (optional)'}
        name="purpose"
        required={type === 'NOC'}
        maxLength={200}
      />
      <Requirements rules={rule} />
      {!!rule.documents.length && (
        <small>
          {missing.length ? 'Required uploads · ' + missing.join(', ') : 'All required documents attached'}
        </small>
      )}
      <Uploads key={type} value={docs} onChange={upload} labels={rule.documents} />
    </Form>
  )
}
function Check({ label, checked, change }) {
  return (
    <label className="row" style={{ alignItems: 'center', cursor: 'pointer' }}>
      <input style={{ width: 17, height: 17 }} type="checkbox" checked={checked} onChange={change} />
      {label}
    </label>
  )
}
function Choices({ label, options, value, change }) {
  return (
    <div className="case-box">
      <strong>{label}</strong>
      {options.map((s) => (
        <Check
          key={s}
          label={s}
          checked={value.includes(s)}
          change={() => change(value.includes(s) ? value.filter((x) => x !== s) : [...value, s])}
        />
      ))}
    </div>
  )
}
export function Settings({ ctx }) {
  const { v } = ctx
  const [current, edit] = useState(null),
    [depts, setDepts] = useState([]),
    [roles, setRoles] = useState([])
  const start = (t) => {
    edit(t)
    setDepts(t.departments || [])
    setRoles(t.steps || [])
  }
  if (!current)
    return (
      <div className="case-stack pad">
        <button className="btn dark" onClick={() => start({ active: true })}>
          <Plus size={16} />
          New certificate type
        </button>
        {v.types.map((t) => (
          <div key={t.id} className="case-box">
            <div className="between wrap">
              <b>{t.name}</b>
              <Tag>{t.active ? 'Active' : 'Inactive'}</Tag>
            </div>
            <small>
              {money(t.fee)} · {t.days} days · {t.documents.length} documents
            </small>
            <button className="btn" onClick={() => start(t)}>
              Edit requirements
            </button>
          </div>
        ))}
      </div>
    )
  const custom = !Object.hasOwn(names, current.id)
  const save = ({ name, fee, days, documents, pending, active }) =>
    ctx.save({
      op: 'type',
      name,
      type: current.id,
      fee: +fee,
      days: +days,
      documents: documents
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      pending: pending === 'yes',
      active: active === 'yes',
      departments: depts,
      steps: roles,
    })
  return (
    <Form busy={ctx.busy} cancel={() => edit(null)} label="Publish rules" onSave={save}>
      {custom ? (
        <Field label="Certificate name" name="name" defaultValue={current.name} maxLength={70} />
      ) : (
        <h3>{current.name}</h3>
      )}
      <div className="case-pair">
        <Field
          label="Fee (Rs)"
          name="fee"
          type="number"
          defaultValue={current.fee || 0}
          min={0}
          max={2147483647}
        />
        <Field
          label="Validity in days"
          name="days"
          type="number"
          defaultValue={current.days || 90}
          min={1}
          max={3650}
        />
      </div>
      <label className="field">
        Required documents
        <textarea
          name="documents"
          defaultValue={current.documents?.join('\n') || ''}
          rows={4}
          placeholder="One document per line"
        />
        <small>Up to five document labels.</small>
      </label>
      {!!v.departments.length && (
        <Choices
          label="Department clearances"
          options={[...new Set([...v.departments, ...depts])]}
          value={depts}
          change={setDepts}
        />
      )}
      <Choices label="Approval steps" options={levels} value={roles} change={setRoles} />
      <small>Leave all steps unchecked to follow the society approval workflow.</small>
      <Select label="New applications" name="active" defaultValue={current.active ? 'yes' : 'no'}>
        <option value="yes">Accept applications</option>
        <option value="no">Pause applications</option>
      </Select>
      {current.id && (
        <Select label="Pending applications" name="pending" defaultValue="no">
          <option value="no">Keep existing rules</option>
          <option value="yes">Apply new rules and restart review</option>
        </Select>
      )}
    </Form>
  )
}

function Confirm({ ctx, item, op, label, children, fields = {} }) {
  const [open, toggle] = useState(false)
  return open ? (
    <div className="case-box">
      <Form
        busy={ctx.busy}
        cancel={() => toggle(false)}
        label={label}
        onSave={(values) => ctx.save({ op, id: item.id, ...fields, ...values })}
      >
        {children}
      </Form>
    </div>
  ) : (
    <button
      disabled={ctx.busy}
      className={'btn' + (op === 'approve' ? ' dark' : '')}
      onClick={() => toggle(true)}
    >
      {label}
    </button>
  )
}
export function Detail({ ctx, item }) {
  const { v, busy } = ctx,
    { rights, day } = v
  const d = item.data,
    r = d.rules
  const missing = r.documents.filter((label) => !item.documents.some((doc) => doc.label === label))
  const pending = r.departments.filter((name) => !d.cleared.includes(name))
  const balance = r.fee - d.receipts.reduce((sum, r) => sum + r.amount, 0)
  const due = balance > 0
  const sealed = !!item.closed_at
  const approve = rights.approve && item.review?.approve !== false
  const reject = rights.reject && item.review?.reject !== false
  const ready =
    !pending.length && !balance && (!r.documents.length || (checkedDocuments(item) && !missing.length))
  const approveLabel = item.review?.final === false ? 'Approve step' : 'Approve and issue'
  return (
    <div className="case-stack">
      {item.issued && (
        <Note>
          {item.revoked_at ? 'Revoked' : expired(item.expires, day) ? 'Expired' : 'Issued'} ·{' '}
          {date(item.issued)} to {date(item.expires)}
        </Note>
      )}
      {d.reason && <Note>{d.reason}</Note>}
      {d.purpose && (
        <div>
          <small>Purpose</small>
          {d.purpose}
        </div>
      )}
      {d.portion && <small>Portion · {d.portion}</small>}
      {d.transferRef && (
        <a className="bare" href={'#transfers/' + d.transfer}>
          Transfer · {d.transferRef}
        </a>
      )}
      {d.handover && <small>Possession letter · {d.handover}</small>}
      {!sealed && (
        <>
          <Requirements rules={r} />
          {d.type === 'NDC' && (
            <Note>Property charges and installments due are checked again at issuance.</Note>
          )}
          {!!r.documents.length && (
            <div className="case-box">
              <strong>Document checks</strong>
              {missing.length ? (
                <small>Upload missing documents · {missing.join(', ')}</small>
              ) : checkedDocuments(item) ? (
                <span className="row">
                  <CheckCircle2 size={16} />
                  Documents verified
                </span>
              ) : (
                <>
                  <small>{r.documents.join(', ')}</small>
                  {rights.edit ? (
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() => ctx.save({ op: 'verify', id: item.id })}
                    >
                      Mark documents verified
                    </button>
                  ) : (
                    <small>Awaiting verification</small>
                  )}
                </>
              )}
            </div>
          )}
          {!!r.departments.length && (
            <div className="case-box">
              <strong>Department clearances</strong>
              {r.departments.map((name) =>
                d.cleared.includes(name) ? (
                  <div className="row" key={name}>
                    <CheckCircle2 size={16} />
                    {name}
                  </div>
                ) : rights.edit ? (
                  <Confirm
                    key={name}
                    ctx={ctx}
                    item={item}
                    op="clear"
                    fields={{ department: name }}
                    label={'Clear · ' + name}
                  >
                    <strong>{name}</strong>
                    <Field label="Clearance reference" name="reference" maxLength={80} />
                  </Confirm>
                ) : (
                  <small key={name}>{name} · Pending</small>
                ),
              )}
            </div>
          )}
          {!!balance && (
            <div className="case-box">
              <strong>
                {due ? 'Fee due' : 'Refund due'} · {money(Math.abs(balance))}
              </strong>
              {rights.edit ? (
                <Confirm
                  ctx={ctx}
                  item={item}
                  op="receipt"
                  fields={{ amount: balance }}
                  label={due ? 'Record fee' : 'Record refund'}
                >
                  <small>
                    Confirm the external {due ? 'payment' : 'refund'} of {money(Math.abs(balance))} before
                    recording it.
                  </small>
                  <Field label="Receipt reference" name="reference" maxLength={80} />
                </Confirm>
              ) : (
                <small>Contact the society office to settle this amount.</small>
              )}
            </div>
          )}
        </>
      )}
      {!!d.receipts.length && (
        <Facts rows={d.receipts.map((x) => [x.reference, money(x.amount) + ' · ' + date(x.date)])} />
      )}
      {!sealed && (
        <>
          {approve && ready && (
            <Confirm ctx={ctx} item={item} op="approve" label={approveLabel}>
              <Note>
                {item.review?.final === false
                  ? 'Approve this step and continue review.'
                  : 'Issue ' +
                    r.name +
                    ' for ' +
                    r.days +
                    ' days. The PDF will be available to the applicant.'}
              </Note>
            </Confirm>
          )}
          {reject && (
            <Confirm ctx={ctx} item={item} op="reject" label="Reject application">
              <Field label="Reason" name="reason" maxLength={200} />
            </Confirm>
          )}
        </>
      )}
      {item.issued && !item.revoked_at && rights.reject && (
        <Confirm ctx={ctx} item={item} op="revoke" label="Revoke certificate">
          <Note>Verification of every copy will show this certificate as revoked.</Note>
          <Field label="Reason for revocation" name="reason" maxLength={200} />
        </Confirm>
      )}
    </div>
  )
}

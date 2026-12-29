import { useState, useEffect } from 'react'
import { Plus, Trash2, CheckCircle2, AlertCircle, ChevronRight } from 'lucide-react'
import { Field, Form } from '../kit'

const docs = ['CNIC', 'NICOP', 'Passport']
const numberFields = {
  CNIC: {
    placeholder: '00000-0000000-0',
    title: '13 digits, with or without dashes',
    maxLength: 17,
    inputMode: 'numeric',
  },
  Passport: { placeholder: 'Passport number', title: '5–24 letters and digits', maxLength: 32 },
  Registration: {
    placeholder: 'Registration number',
    title: '3–48 letters, digits, spaces, dots, slashes or hyphens',
    maxLength: 48,
  },
}
numberFields.NICOP = numberFields.CNIC
function Identity({ prefix = '', type, change, identity, update, optional = false, all = false }) {
  const reg = type === 'Registration'
  const doc = numberFields[type]
  return (
    <div className="mb-doc">
      {(!reg || all) && (
        <label className="field">
          Document
          <select name={prefix + 'idType'} value={type} onChange={(e) => change(e.target.value)}>
            {(all ? [...docs, 'Registration'] : docs).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      )}
      <Field
        label={(reg ? 'Registration number' : 'ID number') + (optional ? ' (optional)' : '')}
        name={prefix + 'identity'}
        autoComplete="off"
        value={identity}
        onChange={(e) => update(e.target.value)}
        required={!optional}
        {...doc}
      />
    </div>
  )
}
function useIdentity(ctx, id, idType, identity) {
  const [result, set] = useState(null)
  const key = [id, idType, identity].join('/')
  const value = identity.trim()
  const valid = docs.slice(0, 2).includes(idType)
    ? /^\d{13}$/.test(value.replace(/[-\s]/g, ''))
    : idType === 'Passport'
      ? /^[a-zA-Z0-9]{5,24}$/.test(value.replace(/[ -]/g, ''))
      : /^[a-zA-Z0-9./ -]{3,48}$/.test(value) && value.replace(/[ ./-]/g, '').length >= 3
  const { api, version } = ctx
  useEffect(() => {
    if (!valid) return
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const { match } = await api({ op: 'check', id, idType, identity, version }, ctrl.signal)
        if (!ctrl.signal.aborted) set({ key, match })
      } catch (e) {
        if (!ctrl.signal.aborted) set({ key, error: e.message })
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [id, idType, identity, valid, key, api, version])
  if (!valid) return { hint: numberFields[idType].title }
  if (result?.key !== key) return { pending: true }
  return result
}
function IdentityResult({ check, ctx }) {
  if (check.hint) return <small>{check.hint}</small>
  if (check.pending) return <small role="status">Checking society records…</small>
  if (check.error)
    return (
      <div role="alert" className="error">
        {check.error}
      </div>
    )
  if (check.match)
    return (
      <div role="alert" className="mb-check conflict">
        <AlertCircle size={18} />
        <div>
          <strong>Possible duplicate</strong>
          <p>{[check.match.name, check.match.login, check.match.status].filter(Boolean).join(' · ')}</p>
          <button className="bare" type="button" onClick={() => ctx.view(ctx.v.people.get(check.match.id))}>
            View record <ChevronRight size={15} />
          </button>
        </div>
      </div>
    )
  return (
    <div role="status" className="mb-check">
      <CheckCircle2 size={17} />
      {ctx.modal.m ? 'No other record uses this identity' : 'No matching identity in ' + ctx.name}
    </div>
  )
}
function RelatedPerson({ p, index, update, remove, nominee }) {
  const label = (nominee ? 'Nominee ' : 'Representative ') + (index + 1)
  const attr = nominee ? 'relation' : 'role'
  const who = nominee ? 'Relationship' : 'Role or designation'
  return (
    <div className="rg-result mb-related">
      <div className="between">
        <h3>{label}</h3>
        {remove && (
          <button
            className="ico"
            aria-label={'Remove ' + label.toLowerCase()}
            type="button"
            onClick={remove}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
      <Field
        label="Full name"
        maxLength={100}
        value={p.name || ''}
        onChange={(e) => update({ name: e.target.value })}
      />
      <Field
        label={who}
        maxLength={80}
        value={p[attr] || ''}
        onChange={(e) => update({ [attr]: e.target.value })}
      />
      <Identity
        prefix={index + '_'}
        type={p.idType || 'CNIC'}
        change={(idType) => update({ idType, identity: '' })}
        identity={p.identity || ''}
        update={(identity) => update({ identity })}
        optional={nominee}
      />
    </div>
  )
}
function RelatedList({ items, set, nominee = false }) {
  return (
    <div className="mb-group">
      {items.map((p, i) => (
        <RelatedPerson
          key={i}
          p={p}
          index={i}
          nominee={nominee}
          update={(changes) => set(items.map((v, j) => (j === i ? { ...p, ...changes } : v)))}
          remove={items.length > 1 || nominee ? () => set(items.filter((_, j) => j !== i)) : null}
        />
      ))}
      {items.length < 20 && (
        <button type="button" className="btn" onClick={() => set([...items, {}])}>
          <Plus size={16} />
          {nominee ? 'Add nominee' : 'Add representative'}
        </button>
      )}
    </div>
  )
}
export function Application({ ctx, m, data, lookup = false }) {
  const initial = m || ctx.modal.seed || {}
  const approved = m?.status === 'Approved'
  const [type, setType] = useState(initial.type || 'Individual')
  const [idType, setDoc] = useState(initial.idType || 'CNIC')
  const [identity, setID] = useState(data?.identity || initial.identity || '')
  const [reps, setReps] = useState(data?.representatives?.length ? data.representatives : [{}])
  const check = useIdentity(ctx, m?.id, idType, identity)
  const invalid = !!(check.hint || check.pending || check.match || check.error)
  function changeDoc(doc) {
    setDoc(doc)
    setID('')
  }
  function choose(t) {
    if ((type === 'Individual') !== (t === 'Individual'))
      changeDoc(t === 'Individual' ? 'CNIC' : 'Registration')
    setType(t)
  }
  const fields = (
    <div className="mb-group">
      <Identity type={idType} change={changeDoc} identity={identity} update={setID} all={lookup} />
      <IdentityResult check={check} ctx={ctx} />
    </div>
  )
  if (lookup)
    return (
      <Form
        {...ctx.form}
        invalid={invalid || !ctx.v.rights.create}
        label="New application"
        onSave={() =>
          ctx.open('New application', {
            seed: { type: idType === 'Registration' ? 'Company' : 'Individual', idType, identity },
          })
        }
      >
        <p className="mb-tip">Check for a matching member or application before creating a new record.</p>
        {fields}
      </Form>
    )
  const submit = (values) =>
    ctx.save({
      op: m ? 'edit' : 'apply',
      id: m?.id,
      name: values.name,
      type,
      idType,
      identity,
      email: values.email,
      phone: values.phone,
      representatives:
        type === 'Individual'
          ? []
          : reps.map((p) => ({
              name: p.name,
              role: p.role,
              idType: p.idType || 'CNIC',
              identity: p.identity,
            })),
    })
  return (
    <Form
      {...ctx.form}
      onSave={submit}
      invalid={invalid}
      label={m?.status === 'Rejected' ? 'Resubmit application' : m ? 'Save changes' : 'Submit application'}
    >
      <label className="field">
        Member type
        <select value={type} onChange={(e) => choose(e.target.value)} disabled={approved} name="type">
          {['Individual', 'Company', 'Organization'].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <Field
        label={type === 'Individual' ? 'Full name' : 'Registered name'}
        name="name"
        defaultValue={m?.name}
        maxLength={100}
        autoComplete="off"
      />
      {fields}
      <Field
        label="Phone (optional)"
        type="tel"
        name="phone"
        defaultValue={m?.phone || ''}
        maxLength={30}
        required={false}
      />
      {!approved && (
        <Field
          label="Email (optional)"
          type="email"
          name="email"
          defaultValue={m?.email || ''}
          maxLength={254}
          required={false}
        />
      )}
      {type !== 'Individual' && (
        <div className="mb-group">
          <h3>Authorized representatives</h3>
          <small>
            A matching ID links an existing member. The {type.toLowerCase()} retains ownership when its
            representative changes.
          </small>
          {approved && (
            <div className="mb-alert">
              Adding, removing or changing a representative’s identity ends the organization’s current login
              and removes its recovery email. The office must issue new credentials and register the email
              again. Editing only names or roles keeps the login active.
            </div>
          )}
          <RelatedList items={reps} set={setReps} />
        </div>
      )}
      {!m && (
        <p className="mb-tip">
          The office assigns a membership number after approval. Portal credentials are issued separately.
        </p>
      )}
    </Form>
  )
}
export function Decision({ ctx, m, approve }) {
  const [manual, choose] = useState(ctx.v.suggested === 'Counter exhausted')
  return (
    <Form
      {...ctx.form}
      label={
        approve ? (m.review?.final === false ? 'Approve step' : 'Approve membership') : 'Reject application'
      }
      onSave={(d) => ctx.save({ op: approve ? 'approve' : 'reject', id: m.id, ...d })}
    >
      <div className="mb-group">
        <h2>{m.name}</h2>
        <small>{[m.type, m.idType, m.masked].join(' · ')}</small>
      </div>
      {approve && m.review?.final === false ? (
        <p className="mb-tip">
          Approve the {m.review.step} step. The office issues the membership number on final approval.
        </p>
      ) : approve ? (
        <>
          <label className="field">
            Membership number
            <select
              value={manual ? 'Manual' : 'Automatic'}
              onChange={(e) => choose(e.target.value === 'Manual')}
            >
              <option value="Automatic">Automatic · {ctx.v.suggested}</option>
              <option value="Manual">Manual override</option>
            </select>
          </label>
          {manual && (
            <Field
              name="login"
              label="Custom membership number"
              maxLength={35}
              autoComplete="off"
              hint="Use letters, numbers, dots, hyphens or underscores."
            />
          )}
          <p className="mb-tip">
            Approval creates a member record. Assign ownership and issue login credentials separately.
          </p>
        </>
      ) : (
        <>
          <label className="field">
            Reason (optional)
            <textarea name="reason" rows="4" maxLength={300} />
          </label>
          <p className="mb-tip">The office can correct and resubmit this application later.</p>
        </>
      )}
    </Form>
  )
}
export function Nominees({ ctx, m, data, property }) {
  const original = data.nominees.filter((p) => p.property === property.id)
  const [items, set] = useState(original.length ? original : [{}])
  return (
    <Form
      {...ctx.form}
      invalid={!original.length && !items.length}
      label="Save nominees"
      onSave={() =>
        ctx.save({
          op: 'nominees',
          id: m.id,
          property: property.id,
          nominees: items.map((p) => ({
            name: p.name,
            relation: p.relation,
            idType: p.idType || 'CNIC',
            identity: p.identity || '',
          })),
        })
      }
    >
      <div className="mb-group">
        <h3>{m.name}</h3>
        <small>
          {property.address} · {property.shares[m.id] / 100}% share
        </small>
      </div>
      <p className="mb-tip">
        Nominees apply only to this member’s share in this holding. Naming a nominee does not transfer
        ownership.
      </p>
      <RelatedList items={items} set={set} nominee />
      {!items.length && original.length > 0 && (
        <div className="notice">Saving will remove all nominees for this share.</div>
      )}
    </Form>
  )
}
export function Primary({ ctx, m, property }) {
  const previous = ctx.v.people.get(property.holder)
  return (
    <Form
      {...ctx.form}
      label="Change primary owner"
      onSave={() => ctx.save({ op: 'primary', id: m.id, property: property.id })}
    >
      <h3>{property.address}</h3>
      <div className="rg-meta">
        <div>
          <small>Current primary</small>
          <strong>{previous?.name}</strong>
        </div>
        <div>
          <small>New primary</small>
          <strong>{m.name}</strong>
        </div>
      </div>
      <p className="mb-tip">
        Shares stay unchanged. {previous?.name} loses access to this property. {m.name} becomes responsible
        for its outstanding bills and active tenancies.
      </p>
      <p className="mb-tip">
        Family access pauses until the new primary owner confirms it. Active renters keep access and receive
        updated login IDs.
      </p>
      <label className="rg-confirm">
        <input type="checkbox" required />I have verified the change of primary owner.
      </label>
    </Form>
  )
}

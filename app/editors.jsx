import { useState } from 'react'
import { Trash2, Plus, ArrowUp, ArrowDown } from 'lucide-react'
import { Field, Password, Form, Tag, Mark, Details, stamp } from './kit'
import {
  modules,
  codes,
  options,
  days,
  states,
  brandColors,
  isApplication,
  applicationLink,
} from '../lib/catalog.mjs'

function Username() {
  return (
    <Field
      label="Administrator username"
      name="username"
      autoComplete="off"
      pattern={'[A-Za-z0-9._\\-]{3,48}'}
      minLength={3}
      maxLength={48}
    />
  )
}
function ProfileForm({ ctx, create }) {
  const { data, save, close, busy } = ctx
  const p = create ? brandColors : data.society.profile
  const [logo, setLogo] = useState(p.logo || ''),
    [problem, error] = useState(''),
    [reading, read] = useState(false)
  async function upload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    read(true)
    error('')
    try {
      if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 5000000) throw Error()
      const img = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      const scale = Math.min(160 / img.width, 160 / img.height, 1)
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      img.close()
      setLogo(canvas.toDataURL('image/png'))
    } catch {
      error('Choose a valid JPEG or PNG up to 5 MB.')
    } finally {
      read(false)
    }
  }
  return (
    <Form
      busy={busy || reading}
      cancel={close}
      label={create ? 'Create society' : 'Save profile'}
      onSave={({ slug, username, password, ...values }) =>
        save(create ? 'societies' : 'profile', { slug, username, password, profile: { ...values, logo } })
      }
    >
      <Field label="Society name" name="name" defaultValue={p.name} maxLength={80} />
      {create && (
        <Field
          label="Society path"
          name="slug"
          hint="Use 3–40 lowercase letters, digits or hyphens. This path is permanent."
          placeholder="example-society"
          maxLength={40}
        />
      )}
      <Field label="City" name="city" defaultValue={p.city} maxLength={60} />
      <Field label="Central office address" name="address" defaultValue={p.address} maxLength={180} />
      <Field
        label="Office phone (optional)"
        name="phone"
        defaultValue={p.phone}
        maxLength={35}
        required={false}
      />
      <div className="row">
        <Mark profile={{ logo }} />
        <label className="field grow">
          Society logo
          <input type="file" accept="image/png,image/jpeg" onChange={upload} />
        </label>
        {logo && (
          <button
            type="button"
            className="bare"
            onClick={() => {
              setLogo('')
              error('')
            }}
          >
            Remove
          </button>
        )}
      </div>
      {problem && <div className="error">{problem}</div>}
      <div className="duo">
        <Field label="Primary color" type="color" defaultValue={p.primary} name="primary" />
        <Field label="Accent color" type="color" defaultValue={p.accent} name="accent" />
      </div>
      {create && (
        <>
          <h3>Society Super Admin</h3>
          <Username />
          <Password label="Initial password" fresh />
          <small>
            Share these credentials privately. All modules start enabled. You can adjust availability after
            creation.
          </small>
        </>
      )}
    </Form>
  )
}

function RuleForm({ ctx, id }) {
  const { data, busy, close, save } = ctx,
    r = data.society.rules[id]
  const [rows, update] = useState(Array.isArray(r) ? r : [])
  const needsPolicy = ['charges', 'applications'].includes(id)
  const multi = (key, label, hint = 'One entry per line') => (
    <label className="field">
      {label}
      <textarea name={key} rows={3} defaultValue={r[key].join('\n')} />
      <small>{hint}</small>
    </label>
  )
  const number = (label, name, min = 0, max = 8760) => (
    <Field label={label} name={name} type="number" min={min} step={1} max={max} defaultValue={r[name]} />
  )
  function publish(values) {
    const { policy, ...form } = values
    let value = form
    if (id === 'calendar')
      value = {
        ...form,
        days: days.filter((d) => form[d]),
        holidays: form.holidays
          .split('\n')
          .map((i) => i.trim())
          .filter(Boolean),
      }
    if (id === 'applications' || id === 'properties')
      value = Object.fromEntries(
        Object.entries(form).map(([k, v]) => [
          k,
          v
            .split('\n')
            .map((i) => i.trim())
            .filter(Boolean),
        ]),
      )
    if (id === 'approvals' || id === 'charges') value = rows
    if (id === 'complaints') value = { ...form, hours: +form.hours, escalate: +form.escalate }
    save('rules', { key: id, value, policy }, 'Operating rules published')
  }
  function move(i, delta) {
    const next = [...rows]
    const [row] = next.splice(i, 1)
    next.splice(i + delta, 0, row)
    update(next)
  }
  return (
    <Form busy={busy} cancel={close} label="Publish changes" onSave={publish}>
      {id === 'calendar' && (
        <>
          <div className="duo">
            <Field label="Opens (PKT)" name="open" type="time" defaultValue={r.open} />
            <Field label="Closes (PKT)" name="close" type="time" defaultValue={r.close} />
          </div>
          <div>
            <h3>Working days</h3>
            <div className="days">
              {days.map((d) => (
                <label className="choice" key={d}>
                  <input type="checkbox" name={d} defaultChecked={r.days.includes(d)} />
                  {d}
                </label>
              ))}
            </div>
          </div>
          {multi('holidays', 'Holidays', 'One date per line in YYYY-MM-DD format.')}
        </>
      )}
      {id === 'applications' && (
        <>
          {multi('requirements', 'Application requirements')}
          {multi('documents', 'Mandatory documents')}
        </>
      )}
      {id === 'properties' && (
        <>
          {multi(
            'levels',
            'Address hierarchy',
            'Enter one level per line, starting with a capital letter. End with Property.',
          )}
          {multi('categories', 'Property categories')}
          {multi('sizes', 'Property sizes')}
          {multi('classes', 'Classifications')}
        </>
      )}
      {id === 'complaints' && (
        <>
          {number('Resolution target (hours)', 'hours', 1)}
          {number('Escalate after deadline (hours)', 'escalate')}
          <Field label="Escalate to" name="officer" defaultValue={r.officer} />
        </>
      )}
      {Array.isArray(r) && (
        <>
          {rows.map((row, i) => {
            const set = (key, v) => update(rows.map((item, j) => (i === j ? { ...item, [key]: v } : item)))
            const money = (label, key, max = 99999999999) => (
              <Field
                label={label}
                type="number"
                min={0}
                max={max}
                step={1}
                value={row[key]}
                onChange={(e) => set(key, e.target.value === '' ? '' : Number(e.target.value))}
              />
            )
            return (
              <section key={i} className="subform stack">
                <div className="between">
                  <b>
                    {id === 'approvals' ? 'Level' : 'Entry'} {i + 1}
                  </b>
                  <div className="row">
                    <button
                      type="button"
                      disabled={i === 0}
                      className="ico"
                      aria-label="Move up"
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={i === rows.length - 1}
                      className="ico"
                      aria-label="Move down"
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      type="button"
                      className="ico red"
                      disabled={rows.length === 1}
                      aria-label="Remove entry"
                      onClick={() => update(rows.filter((_, j) => j !== i))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                {id === 'charges' ? (
                  <>
                    <Field label="Name" value={row.name} onChange={(e) => set('name', e.target.value)} />
                    <label className="field">
                      Type
                      <select value={row.kind} onChange={(e) => set('kind', e.target.value)}>
                        {['Fee', 'Charge', 'Fine'].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <div className="duo">
                      {money('Amount (Rs)', 'amount')}
                      {money('Due in days', 'days', 3650)}
                    </div>
                  </>
                ) : (
                  <>
                    <Field
                      label="Approver role"
                      value={row.role}
                      onChange={(e) => set('role', e.target.value)}
                    />
                    {money('Approval limit (Rs)', 'limit')}
                  </>
                )}
              </section>
            )
          })}
          <button
            className="btn"
            type="button"
            onClick={() =>
              update([
                ...rows,
                id === 'charges' ? { kind: 'Fee', amount: 0, name: '', days: 15 } : { role: '', limit: 0 },
              ])
            }
          >
            <Plus size={16} />
            Add {id === 'charges' ? 'entry' : 'level'}
          </button>
        </>
      )}
      {needsPolicy && (
        <div className="stack tight">
          <h3>Apply this change to</h3>
          <label className="choice">
            <input type="radio" name="policy" required value="future" />
            Future applications only
          </label>
          <label className="choice">
            <input type="radio" name="policy" required value="pending" />
            Pending and future applications
          </label>
          <small>
            Only {id === 'charges' ? 'charges and deadlines' : 'requirements and documents'} will change.
            Resolved cases keep their records.
          </small>
        </div>
      )}
    </Form>
  )
}
export function Editor({ ctx, kind, value: v }) {
  const { data, busy, close, save, pending, go } = ctx,
    s = data.society
  const [module, choose] = useState(codes.find((c) => c !== '01' && s.modules[c] === 'Enabled'))
  const props = { busy, cancel: close }
  if (kind === 'create' || kind === 'profile') return <ProfileForm ctx={ctx} create={kind === 'create'} />
  if (kind === 'rule') return <RuleForm ctx={ctx} id={v} />
  if (kind === 'password')
    return (
      <Form {...props} label="Change and sign out" onSave={(values) => save('password', values)}>
        <p>Changing your password signs you out on all devices.</p>
        <Password name="current" label="Current password" />
        <Password label="New password" fresh />
      </Form>
    )
  if (kind === 'platform')
    return (
      <Form {...props} onSave={({ name }) => save('platform', { name, revision: data.platform.revision })}>
        <Field label="Platform display name" name="name" defaultValue={data.platform.name} maxLength={80} />
        <small>Updates the name across all societies.</small>
      </Form>
    )
  if (kind === 'reset' || kind === 'replace')
    return (
      <Form
        {...props}
        label={kind === 'reset' ? 'Set password' : 'Replace administrator'}
        onSave={(form) => save('administrator', { ...form, operation: kind }, 'Administrator updated')}
      >
        <p>
          Current administrator <b>{data.officers[0].username}</b> · {s.profile.name}
        </p>
        <p className="notice">
          {kind === 'reset'
            ? 'This will end their active sessions. Share the new password privately.'
            : 'The current administrator will lose access immediately. Previous work and attribution will be retained.'}
        </p>
        {kind === 'replace' && <Username />}
        <Password label="New password" fresh />
        {kind === 'replace' && (
          <label className="choice">
            <input type="checkbox" required />
            Confirm replacement
          </label>
        )}
      </Form>
    )
  if (kind === 'modules') {
    const tasks = pending.filter((w) => w.module === v)
    return (
      <Form
        {...props}
        invalid={tasks.length > 0}
        onSave={({ state }) => save('modules', { code: v, state }, 'Module availability updated')}
      >
        <h3>{modules[v]}</h3>
        {states.map((state) => (
          <label className="choice" key={state}>
            <input
              type="radio"
              name="state"
              value={state}
              disabled={state !== 'Enabled' && tasks.length > 0}
              defaultChecked={s.modules[v] === state}
            />
            {state}
          </label>
        ))}
        {tasks.length > 0 ? (
          <div className="notice">
            <p>Resolve {tasks.length} open case(s) to pause or disable this module.</p>
            <button type="button" className="bare" onClick={() => go('work', v)}>
              View open cases
            </button>
          </div>
        ) : (
          <small>Pausing or disabling a module stops new work and keeps its history.</small>
        )}
      </Form>
    )
  }
  if (kind === 'feature')
    return (
      <div className="stack pad">
        <h3>{modules[v]}</h3>
        {Object.entries(options[v]).map(([key, label]) => {
          const on = s.features[v][key]
          return (
            <button
              key={key}
              role="switch"
              aria-checked={on}
              className="between choice"
              disabled={busy}
              onClick={() => save('features', { code: v, key, enabled: !on }, 'Feature updated')}
            >
              {label}
              <span className="switch" />
            </button>
          )
        })}
        <small>Changes take effect immediately for {s.profile.name}.</small>
      </div>
    )
  if (kind === 'work')
    return !module ? (
      <p className="pad">Enable a service module to open a case.</p>
    ) : (
      <Form
        {...props}
        label="Open case"
        onSave={({ title }) => save('work', { title, module, operation: 'submit' }, 'Case opened')}
      >
        <Field label="Case subject" name="title" maxLength={150} />
        <label className="field">
          Module
          <select value={module} onChange={(e) => choose(e.target.value)}>
            {codes
              .filter((c) => c !== '01' && s.modules[c] === 'Enabled')
              .map((c) => (
                <option key={c} value={c}>
                  {modules[c]}
                </option>
              ))}
          </select>
        </label>
        {isApplication(module) && (
          <small>The current charges and document requirements will be saved with this application.</small>
        )}
      </Form>
    )
  if (kind === 'case') {
    const info = (
      <>
        <div className="between">
          <small>
            #{v.id} · {modules[v.module]}
          </small>
          <Tag tone={v.resolved_at ? 'ok' : 'wait'}>{v.resolved_at ? 'Resolved' : 'Open'}</Tag>
        </div>
        <h3>{v.title}</h3>
        <small>Submitted {stamp(v.submitted_at)}</small>
        {Object.keys(v.snapshots).length > 0 && (
          <details>
            <summary>Applicable rules</summary>
            <Details data={v.snapshots} />
          </details>
        )}
      </>
    )
    const linked = applicationLink(v)
    if (linked && !v.resolved_at)
      return (
        <div className="stack pad">
          {info}
          <a className="btn dark" href={'#' + linked.route}>
            {linked.label}
          </a>
        </div>
      )
    if (v.approval && !v.resolved_at)
      return (
        <div className="stack pad">
          {info}
          <a className="btn dark" href={'/' + s.slug + '#accounts/work'}>
            Review assigned approval
          </a>
        </div>
      )
    return v.resolved_at ? (
      <div className="stack pad">
        {info}
        <h3>Resolution</h3>
        <p>{v.resolution}</p>
        <small>
          {v.closed_by} · {stamp(v.resolved_at)}
        </small>
      </div>
    ) : (
      <Form
        {...props}
        label="Resolve case"
        onSave={({ resolution }) =>
          save('work', { operation: 'resolve', id: v.id, resolution }, 'Case resolved')
        }
      >
        {info}
        <label className="field">
          Resolution
          <textarea name="resolution" required rows={3} maxLength={300} />
        </label>
      </Form>
    )
  }
  if (kind === 'history')
    return (
      <div className="stack pad">
        <h3>{v.description}</h3>
        <small>
          {v.username} · {stamp(v.occurred_at)} PKT
        </small>
        <Details data={v.details} />
      </div>
    )
}

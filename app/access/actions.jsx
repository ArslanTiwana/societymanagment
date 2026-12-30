import { OrgAction } from './org-actions'
import { useState } from 'react'
import { Copy, Check, Trash2, Plus, KeyRound, Download } from 'lucide-react'
import { Panel, Line, Field, Password, Form, Tag, Empty } from '../kit'
import { State } from './views'
import { applicationLink, codes, modules } from '../../lib/catalog.mjs'
import {
  labels,
  personnel,
  actions,
  special,
  effective,
  retainKinds,
  serviceModules,
  entryKinds,
} from '../../lib/access/policy.mjs'

function Button({ onClick, children, danger }) {
  return (
    <button className={'btn ' + (danger ? 'warn' : '')} onClick={onClick}>
      {children}
    </button>
  )
}
function Credentials({ item, close, busy }) {
  const [copied, set] = useState(false)
  const { login, secret } = item
  return (
    <div className="stack pad">
      <p>Login ID</p>
      <b className="secret">{login}</b>
      {secret && (
        <>
          <p>Temporary password</p>
          <code className="secret">{secret}</code>
          <small>This password is shown once. Share it directly with the account holder.</small>
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(login + '\n' + secret)
                set(true)
              } catch {
                set('manual')
              }
            }}
          >
            {copied === true ? <Check size={17} /> : <Copy size={17} />}
            {copied === true
              ? 'Copied'
              : copied === 'manual'
                ? 'Select the text to copy'
                : 'Copy login and password'}
          </Button>
        </>
      )}
      <button className="btn dark" onClick={close} disabled={busy}>
        Done
      </button>
    </div>
  )
}
function ShareForm({ ctx, item, op, form }) {
  const owners = ctx.data.members.filter((p) => p.kind === 'owner' && p.status !== 'deceased')
  const creating = op === 'property'
  const [mode, select] = useState(
    item.inheritance
      ? 'inheritance'
      : creating
        ? 'register'
        : Object.keys(item.shares).length === 1
          ? 'sale'
          : 'primary',
  )
  const [rows, set] = useState([{ id: '', share: 100 }])
  const [primary, pick] = useState(0)
  const known = mode === 'primary'
  const change = (i, patch) => set(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)))
  const make = (fields) =>
    ctx.save(op, {
      ...fields,
      mode,
      ...(creating
        ? {
            location: Object.fromEntries(
              ctx.data.levels.map((k, i) => [k, k === 'Property' ? fields.address : fields['loc_' + i]]),
            ),
          }
        : {}),
      property: item.id,
      holder: known ? fields.holder : rows[primary].id,
      shares: rows.map((r) => ({ id: r.id, share: Math.round(Number(r.share) * 100) })),
    })
  return (
    <Form {...form} onSave={make} label={creating ? 'Link property' : 'Complete handover'}>
      {creating ? (
        <>
          {ctx.data.levels.map((k, i) => (
            <Field
              key={k}
              label={k === 'Property' ? 'Property address' : k}
              name={k === 'Property' ? 'address' : 'loc_' + i}
              maxLength={100}
              required={k === 'Property'}
              placeholder={k === 'Property' ? 'House 86' : ''}
            />
          ))}
        </>
      ) : (
        <h3>{item.address}</h3>
      )}
      {!creating && !item.inheritance && (
        <label className="field">
          Change type
          <select value={mode} onChange={(e) => select(e.target.value)}>
            {Object.keys(item.shares).length > 1 && <option value="primary">Change primary owner</option>}
            <option value="sale">Completed sale</option>
          </select>
        </label>
      )}
      {known ? (
        <label className="field">
          Incoming primary owner
          <select required name="holder" defaultValue="">
            <option value="" disabled>
              Select a co-owner
            </option>
            {owners
              .filter((p) => item.shares[p.id] && p.id !== item.holder)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.login}
                </option>
              ))}
          </select>
        </label>
      ) : (
        <>
          <p>{item.inheritance ? 'Verified heirs and shares' : 'Registered owners and shares'}</p>
          {rows.map((r, i) => (
            <div key={i} className="subform stack">
              <label className="field">
                Owner
                <select required value={r.id} onChange={(e) => change(i, { id: e.target.value })}>
                  <option value="">Select a registered owner</option>
                  {owners
                    .filter((p) => p.id !== item.holder)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.login}
                      </option>
                    ))}
                </select>
              </label>
              <Field
                label="Share (%)"
                type="number"
                required
                step=".01"
                min=".01"
                max="100"
                value={r.share}
                onChange={(e) => change(i, { share: e.target.value })}
              />
              <div className="between">
                <label className="row">
                  <input type="radio" checked={primary === i} onChange={() => pick(i)} />
                  Primary owner
                </label>
                {rows.length > 1 && (
                  <button
                    className="ico"
                    type="button"
                    aria-label="Remove owner"
                    onClick={() => {
                      set(rows.filter((_, n) => n !== i))
                      pick(0)
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
          <button type="button" className="btn" onClick={() => set([...rows, { id: '', share: '' }])}>
            <Plus size={16} />
            Add co-owner
          </button>
          <small>
            Total share {rows.reduce((sum, r) => sum + Math.round(+r.share * 100), 0) / 100}% of 100%
          </small>
        </>
      )}
      {!creating && (
        <>
          <p className="notice">
            {mode === 'sale'
              ? 'The seller’s family will lose access to this property.'
              : 'Family members will need confirmation from the incoming owner.'}{' '}
            Active renter IDs will change and passwords will stay the same.
          </p>
          <label className="choice">
            <input type="checkbox" required />I have verified this handover.
          </label>
        </>
      )}
    </Form>
  )
}
function Permissions({ ctx, op, item, form }) {
  const role = op === 'role',
    creating = op === 'workLogin'
  const [roles, setRoles] = useState(item.roles || []),
    [over, setOver] = useState(item.overrides || {})
  const [perms, setPerms] = useState(item.permissions || [])
  const [code, setCode] = useState('02')
  const inherited = effective({ roles, overrides: {} }, ctx.data.roles)
  function control(key, label) {
    const checked = perms.includes(key)
    if (role)
      return (
        <label key={key} className="choice">
          <input
            type="checkbox"
            checked={checked}
            onChange={() => setPerms(checked ? perms.filter((p) => p !== key) : [...perms, key])}
          />
          {label}
        </label>
      )
    return (
      <label key={key} className="between access-choice">
        {label}
        <select
          aria-label={label}
          value={key in over ? (over[key] ? 'allow' : 'deny') : 'inherit'}
          onChange={(e) => {
            const copy = { ...over }
            if (e.target.value === 'inherit') delete copy[key]
            else copy[key] = e.target.value === 'allow'
            setOver(copy)
          }}
        >
          <option value="inherit">Inherit · {inherited.includes(key) ? 'Yes' : 'No'}</option>
          <option value="allow">Allow</option>
          <option value="deny">Deny</option>
        </select>
      </label>
    )
  }
  return (
    <Form
      {...form}
      label={role ? 'Save role' : creating ? 'Issue login' : 'Update permissions'}
      onSave={(fields) =>
        ctx.save(op, {
          kind: 'employee',
          ...fields,
          id: item.id,
          roles,
          overrides: over,
          permissions: perms,
        })
      }
    >
      {role ? (
        <Field label="Role name" name="name" defaultValue={item.name} maxLength={65} />
      ) : (
        <>
          <h3>
            {item.name} · {item.login}
          </h3>
          {creating && ctx.office && (
            <label className="field">
              Work account
              <select name="kind">
                <option value="employee">Employee</option>
                <option value="administrator">Administrator</option>
              </select>
            </label>
          )}
          {ctx.office && (
            <div className="stack tight">
              <h3>Assigned roles</h3>
              {ctx.data.roles.map((r) => (
                <label className="choice" key={r.id}>
                  <input
                    type="checkbox"
                    checked={roles.includes(r.id)}
                    onChange={(e) =>
                      setRoles(e.target.checked ? [...roles, r.id] : roles.filter((v) => v !== r.id))
                    }
                  />
                  {r.name}
                </label>
              ))}
            </div>
          )}
        </>
      )}
      {ctx.office && (
        <>
          <h3>{role ? 'Module permissions' : 'Personal overrides'}</h3>
          <label className="field">
            Module
            <select value={code} onChange={(e) => setCode(e.target.value)}>
              {codes.map((c) => (
                <option key={c} value={c}>
                  {c} · {modules[c]}
                </option>
              ))}
            </select>
          </label>
          <div className={role ? 'duo' : 'stack tight'}>{actions.map((a) => control(code + ':' + a, a))}</div>
          <small>
            Choose another module to edit more actions before saving. Only enabled modules grant access.
          </small>
          <h3>Administrator permissions</h3>
          <div className="stack tight">{special.map((k) => control(k, k))}</div>
          {!creating && item.id && <p className="notice">Changes end the affected work sessions.</p>}
        </>
      )}
    </Form>
  )
}
function Person({ ctx, item: p }) {
  const { data, open, office, enabled, can } = ctx
  const work = personnel.includes(p.kind),
    owner = p.kind === 'owner'
  const primary = data.properties.filter((h) => h.holder === p.id)
  const allowed = enabled && (work ? office || (data.manage && p.kind === 'employee') : can('02:Edit'))
  const links = data.links.filter((l) => l.person === p.id)
  return (
    <div className="stack pad">
      <div className="between">
        <h3>
          {p.login} · {labels[p.kind]}
        </h3>
        <State person={p} />
      </div>
      {work && (
        <>
          <p>{p.job}</p>
          {p.end_date && (
            <small>
              {p.end_reason || 'Employment ends'} · {p.end_date}
            </small>
          )}
          {office && p.issued && (
            <small>
              Roles ·{' '}
              {data.roles
                .filter((r) => p.roles.includes(r.id))
                .map((r) => r.name)
                .join(', ') || 'None'}
            </small>
          )}
        </>
      )}
      {owner && (
        <>
          <small>
            {p.email ? p.email + (p.verified ? ' · Verified' : ' · Unverified') : 'No email on file'}
          </small>
          {data.society.modules['07'] === 'Enabled' && can('07:View') && (
            <a className="bare" href={(office ? '/' + data.society.slug : '') + '#membership/' + p.id}>
              View membership
            </a>
          )}
          <Panel title="Ownership">
            {data.properties
              .filter((h) => h.shares[p.id])
              .map((h) => (
                <Line
                  key={h.id}
                  title={h.address}
                  sub={
                    (h.holder === p.id ? 'Primary owner' : 'Co-owner') + ' · ' + h.shares[p.id] / 100 + '%'
                  }
                  onClick={() => open('holding', 'Property access', h)}
                />
              ))}
            {!primary.length && <p className="pad muted">No primary property assigned.</p>}
          </Panel>
        </>
      )}
      {links.map((l) => (
        <Panel key={l.id}>
          <Line
            title={data.properties.find((t) => t.id === l.property)?.address}
            sub={[l.portion, l.starts, l.ends, l.state].filter(Boolean).join(' · ')}
          />
          {l.attached && <Agreement ctx={ctx} item={l} />}
          {p.kind === 'renter' &&
            l.state === 'active' &&
            data.properties.find((t) => t.id === l.property)?.inheritance &&
            can('02:Edit') && (
              <button className="bare pad" onClick={() => open('departed', 'Confirm renter departure', l)}>
                Confirm departure
              </button>
            )}
        </Panel>
      ))}
      {!['ended', 'deceased'].includes(p.status) && (
        <>
          {work && allowed && !p.issued && (
            <Button onClick={() => open('workLogin', 'Create work login', p)}>Create work login</Button>
          )}
          {owner && !p.issued && primary.length > 0 && can('02:Create') && (
            <Button onClick={() => open('issueOwner', 'Issue owner login', p)}>Issue owner login</Button>
          )}
          {work && office && enabled && p.issued && (
            <Button onClick={() => open('privileges', 'Roles and overrides', p)}>Roles and overrides</Button>
          )}
          {allowed && p.issued && p.status !== 'inactive' && (
            <>
              <Button onClick={() => open('reset', 'Reset password', p)}>
                <KeyRound size={16} />
                Reset password
              </Button>
              {owner && data.email && (
                <Button onClick={() => open('email', 'Assist email change', p)}>Assist email change</Button>
              )}
              {p.status === 'active' ? (
                <Button danger onClick={() => open('suspend', 'Suspend account', p)}>
                  Suspend account
                </Button>
              ) : (
                <Button onClick={() => open('restore', 'Restore access', p)}>Restore access</Button>
              )}
            </>
          )}
          {owner && !p.entity && allowed && (
            <Button danger onClick={() => open('death', 'Record owner death', p)}>
              Record death
            </Button>
          )}
          {work && office && (
            <Button danger onClick={() => open('leave', 'End employment', p)}>
              End employment
            </Button>
          )}
        </>
      )}
    </div>
  )
}
function Agreement({ ctx, item }) {
  return (
    <a className="row pad" href={ctx.path + '?agreement=' + item.id}>
      <Download size={17} />
      Download agreement
    </a>
  )
}

function FamilyForm({ ctx, op, item, form }) {
  const { data, property } = ctx
  const existing = data.links
    .filter((l) => l.state === 'active' && l.person === item.person)
    .map((l) => l.property)
  const [ids, set] = useState(op === 'assign' ? existing : [property.id])
  const removed = existing.filter((id) => !ids.includes(id))
  const choices = data.records.filter(
    (r) =>
      removed.includes(r.property) &&
      r.person === item.person &&
      retainKinds.includes(r.kind) &&
      r.status === 'Open' &&
      !r.retained,
  )
  const [keep, retain] = useState([])
  return (
    <Form
      {...form}
      label={op === 'family' ? 'Create family account' : ids.length ? 'Update access' : 'Remove access'}
      onSave={(b) => ctx.save(op, { ...b, ids, keep, id: item.person })}
    >
      {op === 'family' ? <Field label="Full name" name="name" /> : <h3>{item.name}</h3>}
      <div className="stack tight">
        <b>Assigned properties</b>
        {data.properties.map((p) => (
          <label className="choice" key={p.id}>
            <input
              type="checkbox"
              checked={ids.includes(p.id)}
              onChange={(e) => set(e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id))}
            />
            {p.address}
          </label>
        ))}
      </div>
      {op === 'family' && (
        <small>Access starts immediately, including financial information for the selected properties.</small>
      )}
      {removed.length > 0 && (
        <>
          <p className="notice">
            Open requests will close. Unused passes and future visits and bookings will be cancelled for
            removed properties. Other assignments stay active.
          </p>
          {choices.map((r) => (
            <label key={r.id} className="field">
              {r.kind} · {r.title}
              <select
                required
                defaultValue=""
                onChange={(e) =>
                  retain([...keep.filter((k) => k !== r.id), ...(e.target.value === 'keep' ? [r.id] : [])])
                }
              >
                <option disabled value="">
                  Choose access
                </option>
                <option value="keep">Retain</option>
                <option value="revoke">Revoke</option>
              </select>
            </label>
          ))}
          <label className="choice">
            <input required type="checkbox" />
            Confirm removal
          </label>
        </>
      )}
    </Form>
  )
}
function RenterForm({ ctx, form }) {
  const [agreement, set] = useState(''),
    [pending, wait] = useState(false),
    [mode, choose] = useState('Whole property')
  function attach(e) {
    const file = e.target.files[0]
    set('')
    ctx.problem('')
    if (!file) return
    if (file.size > 2097152 || file.type !== 'application/pdf') {
      e.target.value = ''
      ctx.problem('Choose a PDF up to 2 MB.')
      return
    }
    const reader = new FileReader()
    wait(true)
    reader.onload = () => {
      set(reader.result.split(',')[1])
      wait(false)
    }
    reader.onerror = () => {
      ctx.problem('Choose the file again.')
      wait(false)
    }
    reader.readAsDataURL(file)
  }
  return (
    <Form
      {...form}
      invalid={pending}
      label="Create renter account"
      onSave={(b) => ctx.save('renter', { ...b, property: ctx.property.id, agreement })}
    >
      <b>{ctx.property.address}</b>
      <Field label="Full name" name="name" />
      <label className="field">
        Rented space
        <select value={mode} onChange={(e) => choose(e.target.value)}>
          <option>Whole property</option>
          <option>Portion</option>
        </select>
      </label>
      {mode === 'Portion' && <Field label="Portion name" name="portion" placeholder="Upper floor" />}
      <Field label="Rental start date" name="starts" type="date" />
      <Field label="End date (optional)" name="ends" type="date" required={false} />
      <Field
        label="Agreement (optional)"
        type="file"
        accept="application/pdf"
        hint="PDF up to 2 MB"
        required={false}
        onChange={attach}
      />
      <small>Access starts now and stays active until you end the tenancy, even after the end date.</small>
    </Form>
  )
}
function NewRecord({ ctx, form }) {
  const { data, property } = ctx
  const choices = Object.keys(serviceModules).filter(
    (k) =>
      k !== 'Bill' &&
      data.society.modules[serviceModules[k]] === 'Enabled' &&
      !entryKinds.includes(k) &&
      (k !== 'Booking' || data.society.features['39'].reservations),
  )
  const [kind, pick] = useState(choices[0])
  const categories = data.categories.filter((r) => r.module === serviceModules[kind])
  if (!choices.length) return <Empty>No request types available.</Empty>
  return (
    <Form
      {...form}
      label="Submit request"
      onSave={(b) =>
        ctx.save('record', {
          ...b,
          kind,
          property: property.id,
          date: b.date ? new Date(b.date).toISOString() : null,
        })
      }
    >
      <b>{property.address}</b>
      <label className="field">
        Request type
        <select value={kind} onChange={(e) => pick(e.target.value)}>
          {choices.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {categories.length > 0 && (
        <label className="field">
          Service category
          <select name="category" key={kind}>
            <option value="">Route automatically</option>
            {categories.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <Field name="title" label="Description" maxLength={150} />
      {['Booking', 'Home visit'].includes(kind) && (
        <Field label="Preferred date and time" type="datetime-local" name="date" />
      )}
      <small>
        This records your request. Entry permissions and reservations require separate confirmation.
      </small>
    </Form>
  )
}
const warnings = {
  suspend: 'Active sessions will end. Property links and rental history stay intact.',
  restore: 'This account will be able to sign in again.',
  reset: 'This replaces the password on every linked property and signs the person out on all devices.',
  confirm:
    'The existing login will receive an updated ID under your membership number. The password stays the same.',
  terminate:
    'This ends access, closes open requests, cancels pending passes and future services, revokes linked registrations and transfers unpaid balances to you.',
  departed:
    'Entry permissions will be suspended. The tenancy and login will remain open until the incoming owner ends the tenancy.',
  death:
    'This ends the owner’s login immediately. Family and renter access continues while inheritance is pending.',
  withdraw: 'The request will be cancelled. Booking refunds depend on the applicable policy.',
}
export function Actions({ ctx, op, item: p }) {
  const { close, busy, save, open, data, can, office } = ctx
  const form = { cancel: close, busy }
  const identity = (
    <label className="choice">
      <input type="checkbox" name="identity" required />I verified the owner’s identity.
    </label>
  )
  if (op.startsWith('org')) return <OrgAction ctx={ctx} op={op} item={p} />
  if (op === 'issued') return <Credentials item={p} close={close} busy={busy} />
  if (op === 'switch')
    return data.properties.map((r) => (
      <Line
        key={r.id}
        title={r.address}
        onClick={() => {
          ctx.pick(r.id)
          close()
        }}
      />
    ))
  if (op === 'person') return <Person ctx={ctx} item={p} />
  if (op === 'holding')
    return (
      <div className="pad stack">
        <h3>{p.address}</h3>
        {p.inheritance && <Tag tone="wait">Inheritance pending</Tag>}
        {Object.entries(p.shares).map(([id, n]) => (
          <Line
            key={id}
            title={data.members.find((m) => m.id === id)?.name}
            sub={(id === p.holder ? 'Primary' : 'Co-owner') + ' · ' + n / 100 + '%'}
          />
        ))}
        {can('02:Edit') &&
          data.society.modules['07'] === 'Enabled' &&
          can('07:View') &&
          can('07:Edit') &&
          (data.society.modules['10'] === 'Enabled'
            ? can('10:View') &&
              can('10:Create') && (
                <a
                  className="btn"
                  href={(data.actor.super ? '/' + data.society.slug : '') + '#transfers/new/' + p.id}
                >
                  Start transfer
                </a>
              )
            : data.society.modules['10'] === 'Disabled' && (
                <Button
                  onClick={() =>
                    open('transfer', p.inheritance ? 'Complete inheritance' : 'Change ownership', p)
                  }
                >
                  {p.inheritance ? 'Complete inheritance' : 'Change ownership'}
                </Button>
              ))}
        {data.links
          .filter((l) => l.property === p.id && l.state !== 'ended')
          .map((l) => {
            const m = data.members.find((a) => a.id === l.person)
            return (
              <Line
                key={l.id}
                title={m.name}
                sub={labels[m.kind] + ' · ' + l.state}
                onClick={() => open('person', m.name, m)}
              />
            )
          })}
      </div>
    )
  if (op === 'link')
    return (
      <div className="pad stack">
        <b>{p.login}</b>
        <p>{p.portion || 'Whole property'}</p>
        {p.starts && (
          <small>
            {p.starts} – {p.ends || 'Open-ended'}
          </small>
        )}
        {p.attached && <Agreement ctx={ctx} item={p} />}
        {p.state === 'confirm' ? (
          <Button onClick={() => open('confirm', 'Confirm family member', p)}>Confirm access</Button>
        ) : (
          p.state !== 'ended' && (
            <>
              <Button onClick={() => open('reset', 'Reset password', p)}>Reset password</Button>
              {p.kind === 'family' ? (
                <Button onClick={() => open('assign', 'Manage property access', p)}>Manage properties</Button>
              ) : (
                <Button danger onClick={() => open('terminate', 'End tenancy', p)}>
                  End tenancy
                </Button>
              )}
            </>
          )
        )}
      </div>
    )
  if (['transfer', 'property'].includes(op)) return <ShareForm ctx={ctx} item={p} op={op} form={form} />
  if (['family', 'assign'].includes(op)) return <FamilyForm ctx={ctx} item={p} op={op} form={form} />
  if (op === 'renter') return <RenterForm ctx={ctx} form={form} />
  if (['privileges', 'workLogin', 'role'].includes(op))
    return <Permissions ctx={ctx} item={p} op={op} form={form} />
  if (op === 'record') return <NewRecord ctx={ctx} form={form} />
  if (op === 'reviewPayment') {
    const info = (
      <>
        <h3>
          {p.title} · Rs {p.amount.toLocaleString()}
        </h3>
        <small>
          {p.address} · {p.creator}
        </small>
        <Line title="Reference" sub={p.reference + ' · Paid ' + p.paid_on}>
          <Tag>{p.status}</Tag>
        </Line>
      </>
    )
    const choices = ['Approve', 'Reject'].filter((v) => can('21:' + v))
    if (!choices.length || p.status !== 'Pending') return <div className="stack pad">{info}</div>
    return (
      <Form {...form} onSave={(b) => save(op, { id: p.id, ...b })} label="Submit review">
        {info}
        <label className="field">
          Decision
          <select name="decision" required defaultValue="">
            <option disabled value="">
              Select a decision
            </option>
            {choices.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="choice">
          <input type="checkbox" required />I checked the payment against the office records.
        </label>
      </Form>
    )
  }
  if (op === 'closeRequest') {
    const info = (
      <>
        <h3>{p.title}</h3>
        <p>
          {p.address} · {p.creator}
        </p>
        <Tag>{p.kind}</Tag>
      </>
    )
    const linked = data.work?.find((w) => w.request_id === p.id)
    if (linked?.approval)
      return (
        <div className="stack pad">
          {info}
          <Button onClick={() => open('orgCase', 'Case #' + linked.id, linked)}>
            View required approval
          </Button>
        </div>
      )
    if (!can(serviceModules[p.kind] + ':Edit')) return <div className="stack pad">{info}</div>
    return (
      <Form {...form} label="Close request" onSave={() => save(op, { id: p.id })}>
        {info}
        <p>Closing the request records the office review. It does not issue a gate pass or a reservation.</p>
        <label className="choice">
          <input type="checkbox" required />I have handled this request.
        </label>
      </Form>
    )
  }
  if (op === 'pay')
    return (
      <Form
        {...form}
        label="Submit for verification"
        onSave={(b) => save(op, { ...b, id: p.id, amount: +b.amount })}
      >
        <h3>{p.title}</h3>
        <p>Enter details of a payment already made to the office. This form does not transfer funds.</p>
        <Field
          label="Amount (Rs)"
          type="number"
          min={1}
          step={1}
          max={p.charge - p.paid}
          defaultValue={p.charge - p.paid}
          name="amount"
        />
        <Field
          label="Actual payment date"
          type="date"
          name="paidOn"
          max={new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Karachi' }).format(new Date())}
        />
        <Field label="Receipt or transfer reference" maxLength={80} name="reference" />
      </Form>
    )
  if (op === 'detail')
    return (
      <div className="stack pad">
        <h3>{p.title}</h3>
        <Line title={p.kind} sub={p.creator}>
          <Tag>{p.status}</Tag>
        </Line>
        {p.charge > 0 && (
          <>
            <Line title="Amount" sub={'Rs ' + p.charge} />
            <Line title="Paid" sub={'Rs ' + p.paid} />
            {p.kind === 'Bill' && (
              <Line title="Outstanding" sub={'Rs ' + (p.charge - p.paid)}>
                <Tag>{p.pay ? 'Can pay' : 'View only'}</Tag>
              </Line>
            )}
            {p.refund_due !== null && <Line title="Refund due" sub={'Rs ' + p.refund_due} />}
          </>
        )}
        {data.payments
          .filter((t) => t.bill === p.id)
          .map((t) => (
            <Line key={t.id} title={'Rs ' + t.amount} sub={t.reference}>
              <Tag>{t.status}</Tag>
            </Line>
          ))}
        {p.pay && !data.payments.some((t) => t.bill === p.id && t.status === 'Pending') && (
          <Button onClick={() => open('pay', 'Record a payment', p)}>Submit payment details</Button>
        )}
        {p.edit && (
          <Button danger onClick={() => open('withdraw', 'Cancel request', p)}>
            Cancel request
          </Button>
        )}
      </div>
    )
  const linked = op === 'task' && applicationLink(p)
  if (linked)
    return (
      <div className="stack pad">
        <h3>{p.title}</h3>
        <a className="btn dark" href={(office ? '/' + data.society.slug : '') + '#' + linked.route}>
          {linked.label}
        </a>
      </div>
    )
  if (op === 'task')
    return (
      <div className="stack pad">
        <h3>{p.title}</h3>
        <small>
          {p.department} · {p.escalated ? 'Society Super Admin' : p.assignee || 'Unassigned'}
        </small>
        {data.assign && !p.escalated && (
          <Button onClick={() => open('assignTask', 'Assign work', p)}>Assign work</Button>
        )}
        {(!p.escalated || office) &&
          (p.approval
            ? can(p.module + ':Approve') || can(p.module + ':Reject')
            : can(p.module + ':Edit')) && (
            <Button onClick={() => open('decide', p.approval ? 'Approval decision' : 'Resolve work', p)}>
              {p.approval ? 'Review approval' : 'Resolve work'}
            </Button>
          )}
      </div>
    )
  if (op === 'assignTask')
    return (
      <Form
        {...form}
        label="Save assignment"
        onSave={(fields) => save(op, { id: p.id, ...fields, approval: !!fields.approval })}
      >
        <h3>{p.title}</h3>
        <label className="field">
          Assigned to
          <select name="assignee" defaultValue={p.assigned_to || ''}>
            <option value="">Unassigned</option>
            {data.employees
              .filter(
                (e) =>
                  e.status === 'active' &&
                  e.issued &&
                  (!e.permissions || e.permissions.includes(p.module + ':View')),
              )
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} · {e.login}
                </option>
              ))}
          </select>
        </label>
        <label className="choice">
          <input type="checkbox" name="approval" defaultChecked={p.approval} />
          Pending approval
        </label>
      </Form>
    )
  if (op === 'decide')
    return (
      <Form {...form} label="Submit decision" onSave={(fields) => save(op, { id: p.id, ...fields })}>
        <h3>{p.title}</h3>
        {p.approval && (
          <label className="field">
            Decision
            <select required defaultValue="" name="decision">
              <option value="" disabled>
                Select
              </option>
              {['Approve', 'Reject']
                .filter((a) => can(p.module + ':' + a))
                .map((a) => (
                  <option key={a}>{a}</option>
                ))}
            </select>
          </label>
        )}
        <Field label="Decision note" name="note" maxLength={260} />
      </Form>
    )
  if (op === 'numbers')
    return (
      <Form
        {...form}
        onSave={(b) => save(op, { ...b, digits: +b.digits, next_number: +b.next_number, step: +b.step })}
      >
        <Field
          label="Prefix (optional)"
          name="prefix"
          maxLength={12}
          defaultValue={data.settings.prefix}
          required={false}
        />
        {[
          ['digits', 'Minimum digits', 12],
          ['next_number', 'Next number', 999999999],
          ['step', 'Increment', 1000],
        ].map(([k, label, max]) => (
          <Field
            key={k}
            type="number"
            min={1}
            max={max}
            defaultValue={data.settings[k]}
            name={k}
            label={label}
          />
        ))}
        <small>Existing membership numbers stay unchanged. The counter skips numbers already in use.</small>
      </Form>
    )
  if (op === 'employee') {
    const teams = (data.org?.teams || []).filter((d) => d.state === 'Active')
    return (
      <Form {...form} label="Add employee" onSave={(b) => save(op, b)}>
        <Field label="Full name" name="name" maxLength={100} />
        <Field label="Employee ID" name="login" />
        <Field label="Job title" name="job" />
        <label className="field">
          Department
          <select name="department" required={teams.length > 0} defaultValue="">
            <option value="" disabled>
              Choose department
            </option>
            {teams.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <small>Work logins are issued separately after registration. The employee is assigned to this department as their primary team.</small>
      </Form>
    )
  }
  if (op === 'issueOwner' || op === 'change')
    return (
      <Form
        {...form}
        label={op === 'change' ? 'Update and sign out' : 'Issue login'}
        onSave={(b) => save(op, { ...b, id: p.id })}
      >
        {op === 'change' ? (
          <Password label="Current password" name="current" />
        ) : (
          <b>
            {p.name} · {p.login}
          </b>
        )}
        <Password fresh label="New password" />
      </Form>
    )
  if (op === 'leave')
    return (
      <Form {...form} label="Save end date" onSave={(b) => save(op, { ...b, id: p.id })}>
        <b>{p.name}</b>
        <label className="field">
          Reason
          <select name="reason">
            <option>Resignation</option>
            <option>Retirement</option>
            <option>Termination</option>
          </select>
        </label>
        <Field
          label="Effective date (Pakistan time)"
          type="date"
          name="date"
          defaultValue={p.end_date || ''}
        />
        <p className="notice">
          On this date work access ends, open tasks return to the queue and pending approvals go to the
          Society Super Admin.
        </p>
      </Form>
    )
  if (op === 'email')
    return (
      <Form
        {...form}
        label="Send verification link"
        onSave={(b) => save(op, { id: p.id, email: b.email, identity: !!b.identity })}
      >
        <Field
          type="email"
          name="email"
          label="Email address"
          defaultValue={p.verified ? '' : p.email || ''}
        />
        {!ctx.owner
          ? identity
          : p.verified && (
              <small>Confirm this change at your existing email address, then verify the new one.</small>
            )}
      </Form>
    )
  return (
    <Form
      {...form}
      label="Confirm"
      onSave={(b) => save(op, { id: p.person || p.id, property: p.property, identity: !!b.identity })}
    >
      <h3>{p.name || p.title || p.login}</h3>
      <p className="notice">{warnings[op]}</p>
      {op === 'reset' && p.kind === 'owner' && identity}
      <label className="choice">
        <input type="checkbox" required />I confirm this action.
      </label>
    </Form>
  )
}

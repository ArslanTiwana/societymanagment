import { useState, useEffect } from 'react'
import {
  ArrowUpRight,
  BadgeCheck,
  ChevronRight,
  Eye,
  EyeOff,
  FilePenLine,
  House,
  IdCard,
  X,
} from 'lucide-react'
import { Line, Panel, stamp, date } from '../kit'
import { Status, SymbolMark, account } from './directory'

function Document({ type, value }) {
  const [show, toggle] = useState(false)
  if (!value) return null
  return (
    <div className="mb-secret">
      <span>
        {type} · {show ? value : '•••• ' + value.slice(-Math.min(value.length - 1, 4))}
      </span>
      <button
        className="ico"
        type="button"
        aria-label={(show ? 'Hide ' : 'Show ') + type + ' number'}
        aria-pressed={show}
        onClick={() => toggle(!show)}
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  )
}
function Shares({ ctx, owners }) {
  return (
    <div className="mb-shares">
      {Object.entries(owners.shares).map(([id, points]) => {
        const person = ctx.v.people.get(id)
        return (
          <button className="between" key={id} disabled={!person} onClick={() => ctx.view(person)}>
            <span>
              {person?.name || 'Former member'}
              {id === owners.holder && <small> · Primary</small>}
            </span>
            <strong>{points / 100}%</strong>
          </button>
        )
      })}
    </div>
  )
}
function Related({ ctx, p }) {
  const match = ctx.v.people.get(p.member)
  return (
    <div className="mb-contact">
      <div className="between">
        <strong>{p.name}</strong>
        <small>{p.role || p.relation}</small>
      </div>
      <Document type={p.idType} value={p.identity} />
      {match && (
        <button className="bare" onClick={() => ctx.view(match)}>
          Member {match.login}
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  )
}
function primary(ctx, p, m) {
  return (
    ctx.v.rights.primary &&
    !p.retired &&
    !p.inheritance &&
    p.holder !== m.id &&
    m.accountStatus !== 'deceased' && (
      <button className="bare" onClick={() => ctx.open('Change primary owner', { property: p, m })}>
        Make primary
      </button>
    )
  )
}
export function Holding({ ctx, p }) {
  return (
    <div className="rg-detail mb-data">
      <div className="rg-intro">
        <div className="between">
          <small>{p.reference}</small>
          <Status value={p.retired ? 'Retired' : p.inheritance ? 'Inheritance' : 'Current'} />
        </div>
        <h2>{p.address}</h2>
        {ctx.v.rights.registry && (
          <a className="bare mb-start" href={'#registry/' + p.id}>
            Property details <ArrowUpRight size={15} />
          </a>
        )}
      </div>
      <Panel title={p.retired ? 'Owners at retirement' : 'Ownership shares'}>
        {Object.entries(p.shares).map(([id, points]) => {
          const m = ctx.v.people.get(id)
          if (!m)
            return (
              <Line key={id} title="Former member">
                {points / 100}%
              </Line>
            )
          return (
            <div key={id} className="mb-contact">
              <div className="between">
                <button className="rg-label" onClick={() => ctx.view(m)}>
                  <SymbolMark type={m.type} />
                  <span>
                    <b>{m.name}</b>
                    <small>
                      {m.login} · {id === p.holder ? 'Primary owner' : 'Co-owner'}
                    </small>
                  </span>
                </button>
                <strong>{points / 100}%</strong>
              </div>
              <div className="row wrap between">
                <button className="bare" onClick={() => ctx.view(m)}>
                  View member
                  <ChevronRight size={14} />
                </button>
                {primary(ctx, p, m)}
              </div>
            </div>
          )
        })}
      </Panel>
      {Object.keys(p.shares).length > 1 && (
        <p>Only the primary owner can manage this property in the resident portal.</p>
      )}
    </div>
  )
}
function MemberHoldings({ ctx, m, data }) {
  const historical = ctx.v.properties.filter((p) => p.retired && p.shares[m.id])
  return (
    <>
      <h3>Holdings · {m.holdings.length}</h3>
      {!m.holdings.length && <p className="mb-tip">No current property is registered to this member.</p>}
      {m.holdings.map((p) => {
        const nominees = data.nominees.filter((person) => person.property === p.id)
        return (
          <section className="mb-holding" key={p.id}>
            <div className="mb-contact">
              <div className="between">
                <small>{p.reference}</small>
                <strong>{p.shares[m.id] / 100}%</strong>
              </div>
              <button className="mb-address" onClick={() => ctx.holding(p)}>
                {p.address}
                <ChevronRight size={15} />
              </button>
              <div className="row between wrap">
                <small>{m.id === p.holder ? 'Primary owner' : 'Co-owner · No portal access'}</small>
                {primary(ctx, p, m)}
              </div>
              {p.inheritance && <Status value="Inheritance" />}
            </div>
            {nominees.map((person, i) => (
              <Related key={i} p={person} ctx={ctx} />
            ))}
            <div className="mb-nominees between wrap">
              <small>Nominees · {nominees.length}</small>
              {ctx.v.rights.edit && !p.inheritance && m.accountStatus !== 'deceased' && (
                <button
                  className="bare"
                  onClick={() => ctx.open('Manage nominees', { m, data, property: p })}
                >
                  Manage nominees
                </button>
              )}
            </div>
          </section>
        )
      })}
      {historical.length > 0 && (
        <Panel title="Retired holdings">
          {historical.map((p) => (
            <Line
              key={p.id}
              title={p.address}
              sub={p.reference + ' · ' + p.shares[m.id] / 100 + '%'}
              icon={House}
              onClick={() => ctx.holding(p)}
            />
          ))}
        </Panel>
      )}
      {data.transfers.length > 0 && (
        <div className="mb-group">
          <h3>Ownership history</h3>
          {data.transfers.map((t, i) => {
            const p = ctx.v.propertyIndex.get(t.property)
            return (
              <details key={i}>
                <summary>
                  <strong>
                    {t.event === 'primary'
                      ? 'Primary owner change'
                      : t.event[0].toUpperCase() + t.event.slice(1)}
                  </strong>
                  <small>
                    {date(t.at)} · {p?.address || 'Previous holding'}
                  </small>
                </summary>
                <div className="mb-group">
                  <small>Before</small>
                  <Shares ctx={ctx} owners={t.original} />
                  <small>After</small>
                  <Shares ctx={ctx} owners={t.resulting} />
                </div>
              </details>
            )
          })}
        </div>
      )}
    </>
  )
}
function Profile({ ctx, m, data }) {
  const { v } = ctx
  const approved = m.status === 'Approved',
    pending = m.status === 'Pending'
  const primaryOwner = m.holdings.some((p) => p.holder === m.id)
  return (
    <>
      <div className="row wrap">
        {pending && v.rights.approve && m.review?.approve !== false && (
          <button className="btn small dark" onClick={() => ctx.open('Approve membership', { m, data })}>
            <BadgeCheck size={16} />
            Approve
          </button>
        )}
        {pending && v.rights.reject && m.review?.reject !== false && (
          <button className="btn small" onClick={() => ctx.open('Reject application', { m, data })}>
            <X size={14} />
            Reject
          </button>
        )}
        {v.rights.edit && !(m.review?.position > 1) && (
          <button
            className={'btn small ' + (pending ? '' : 'dark')}
            onClick={() => ctx.open(approved ? 'Edit member' : 'Edit application', { m, data })}
          >
            <FilePenLine size={14} />
            {approved ? 'Edit member' : 'Edit application'}
          </button>
        )}
        {approved && v.rights.accounts && (
          <a className="btn small" href={ctx.account(m.id)}>
            <IdCard size={16} />
            Account
          </a>
        )}
      </div>
      {m.status === 'Rejected' && (
        <p className="mb-tip">
          {m.reason || 'This application was rejected.'}
          {v.rights.edit ? ' Edit the application to resubmit it.' : ''}
        </p>
      )}
      {!data.identity && (
        <p className="mb-tip">
          An identity document is missing.{v.rights.edit ? ' Edit this member to complete the record.' : ''}
        </p>
      )}
      {m.review && (
        <p className="mb-tip">
          Step {m.review.position} of {m.review.total} · {m.review.step}
        </p>
      )}
      <Panel title={approved ? 'Member record' : 'Application record'}>
        {data.identity && (
          <div className="mb-contact">
            <Document type={m.idType} value={data.identity} />
          </div>
        )}
        {m.phone && (
          <Line title="Phone">
            <span>{m.phone}</span>
          </Line>
        )}
        {m.email && (
          <Line title="Email">
            <span>{m.email}</span>
          </Line>
        )}
        <Line title={approved ? (m.approved ? 'Member since' : 'Record created') : 'Submitted'}>
          {date(m.approved || m.created)}
        </Line>
        {approved && (
          <Line title="Portal access">
            {m.issued
              ? account(m)
              : primaryOwner || !v.rights.registry
                ? 'Not issued'
                : 'No primary holding'}
          </Line>
        )}
      </Panel>
      {m.type !== 'Individual' && (
        <Panel title={'Representatives · ' + data.representatives.length}>
          {data.representatives.map((rep, i) => (
            <Related key={i} p={rep} ctx={ctx} />
          ))}
          {!data.representatives.length && <Line title="No representatives registered" />}
        </Panel>
      )}
      {approved && v.rights.registry && <MemberHoldings ctx={ctx} m={m} data={data} />}
      {data.history.length > 0 && (
        <div>
          <h3>Membership history</h3>
          {data.history.map((h, i) => (
            <div className="rg-log" key={i}>
              <div>
                {h.event}
                {h.note && <small>{h.note}</small>}
              </div>
              <small>{stamp(h.at)}</small>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
export function MemberDetail({ ctx, m }) {
  const [data, set] = useState(null),
    [error, fail] = useState(''),
    [tries, retry] = useState(0)
  const { api } = ctx
  useEffect(() => {
    const ctrl = new AbortController()
    api(null, ctrl.signal, m.id)
      .then((d) => {
        if (!ctrl.signal.aborted) set(d)
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(e.message)
      })
    return () => ctrl.abort()
  }, [m.id, api, tries])
  return (
    <div className="rg-detail mb-data">
      {ctx.modal.notice && (
        <div role="status" className="mb-check">
          <BadgeCheck size={17} />
          {ctx.modal.notice}
        </div>
      )}
      <div className="rg-intro">
        <div className="between">
          <small>
            {m.type}
            {m.login ? ' · ' + m.login : ''}
          </small>
          <Status value={m.status} />
        </div>
        <h2>{m.name}</h2>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}{' '}
          <button
            className="bare"
            onClick={() => {
              fail('')
              retry(tries + 1)
            }}
          >
            Retry
          </button>
        </div>
      )}
      {!error && !data && <small role="status">Opening record…</small>}
      {data && <Profile ctx={ctx} m={m} data={data} />}
    </div>
  )
}

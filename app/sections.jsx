import { useState } from 'react'
import {
  ArrowUpRight,
  ChevronRight,
  SlidersHorizontal,
  ArrowRight,
  KeyRound,
  ShieldCheck,
  CalendarDays,
  Files,
  BookOpen,
  Headphones,
  Building2,
  FileCheck2,
  Car,
  ClipboardList,
  Settings2,
  Layers,
  History as Clock,
  MapPin,
  UserRound,
  LockKeyhole,
  Pencil,
  HandCoins,
} from 'lucide-react'
import { date, stamp, Tag, Panel, Line, Table, Empty, Toolbar, Mark } from './kit'
import { codes, modules, states, options, ruleNames } from '../lib/catalog.mjs'
const includes = (term, ...values) => values.join(' ').toLowerCase().includes(term.trim().toLowerCase())
function Title({ children, action }) {
  return (
    <div className="between title">
      <h1>{children}</h1>
      {action}
    </div>
  )
}
function Link({ onClick, children }) {
  return (
    <button className="bare" onClick={onClick}>
      {children}
    </button>
  )
}
const groups = [
  ['Administration', 1, 4],
  ['Land and ownership', 5, 12],
  ['Residents and security', 13, 19],
  ['Finance', 20, 25],
  ['Operations', 26, 35],
  ['Governance and services', 36, 40],
]
const ruleIcons = {
  calendar: CalendarDays,
  charges: HandCoins,
  applications: Files,
  approvals: ShieldCheck,
  complaints: Headphones,
  properties: Building2,
}
export function Overview({ ctx }) {
  const { data, open, go, pending, root } = ctx
  const { actor, directory, society: s, work, history } = data
  const enabled = codes.filter((c) => s.modules[c] === 'Enabled')
  const counts = codes
    .map((c) => [c, pending.filter((w) => w.module === c).length])
    .filter((v) => v[1])
    .sort((a, b) => b[1] - a[1])
  const metrics = [
    root
      ? [
          'Societies',
          directory.length,
          directory.length === 1 ? '1 central office' : directory.length + ' central offices',
          'societies',
        ]
      : ['Society administrator', 1, 'Active appointment', 'administrators'],
    ['Enabled modules', enabled.length, 'Of ' + codes.length + ' modules', 'modules'],
    ['Open cases', pending.length, counts.length + ' modules with work', 'work'],
    ['Operating rules', Object.keys(s.rules).length, 'Configuration groups', 'rules'],
  ]
  return (
    <>
      <Title
        action={
          <div className="actions">
            <button className="btn" onClick={() => go('history')}>
              <Clock size={16} />
              Change history
            </button>
            <button className="btn dark" onClick={() => go('modules')}>
              <SlidersHorizontal size={16} />
              {root ? 'Manage modules' : 'Features'}
            </button>
          </div>
        }
      >
        {root ? 'Platform overview' : 'Society overview'}
      </Title>
      {actor.initial && (
        <div className="alert">
          <KeyRound size={19} />
          <strong>Initial password in use</strong>
          <p>Choose a private password for your account.</p>
          <Link onClick={() => open('password')}>
            Change password <ChevronRight size={15} />
          </Link>
        </div>
      )}
      <div className="panel metrics">
        {metrics.map(([label, num, sub, id]) => (
          <button key={id} className="metric" onClick={() => go(id)}>
            <span className="stat-label wide">
              {label}
              <ArrowUpRight size={15} />
            </span>
            <b className="stat-number">{num}</b>
            <small>{sub}</small>
          </button>
        ))}
      </div>
      <div className="homegrid">
        <Panel title="Module availability" action={<Link onClick={() => go('modules')}>View modules</Link>}>
          <div className="bars">
            {groups.map(([label, start, end]) => {
              const n = enabled.filter((c) => +c >= start && +c <= end).length,
                max = end - start + 1
              return (
                <button key={label} onClick={() => go('modules', 'group-' + start)}>
                  <span>{label}</span>
                  <span className="track">
                    <i style={{ width: (100 * n) / max + '%' }} />
                  </span>
                  <strong>
                    {n} of {max}
                  </strong>
                </button>
              )
            })}
          </div>
        </Panel>
        <Panel
          className="approvals"
          title={
            <>
              Pending work <Tag tone="fail">{pending.length}</Tag>
            </>
          }
          action={<Link onClick={() => go('work')}>View all</Link>}
        >
          {counts.slice(0, 5).map(([code, n]) => (
            <Line
              key={code}
              icon={{ '09': FileCheck2, 11: Files, 15: Car, 26: Headphones }[code] || ClipboardList}
              title={modules[code]}
              onClick={() => go('work', code)}
            >
              <strong>{n}</strong>
            </Line>
          ))}
          {!counts.length && <Empty>All work is up to date.</Empty>}
        </Panel>
      </div>
      <Panel
        title={pending.length ? 'Open cases' : 'Recent work'}
        action={<Link onClick={() => go('work', pending.length ? '' : 'all')}>Open register</Link>}
      >
        <WorkTable items={(pending.length ? pending : work).slice(0, 5)} open={open} />
      </Panel>
      <Panel title="Recent changes" action={<Link onClick={() => go('history')}>View history</Link>}>
        {history.slice(0, 3).map((row) => (
          <Line
            key={row.id}
            title={row.description}
            sub={row.username + ' · ' + stamp(row.occurred_at)}
            onClick={() => open('history', row)}
          />
        ))}
      </Panel>
    </>
  )
}
export function Directory({ ctx: { data, open, select } }) {
  const [q, set] = useState('')
  const all = data.directory.filter((s) => includes(q, s.name, s.slug, s.city, s.username))
  return (
    <>
      <Title>Societies</Title>
      <Panel>
        <Toolbar query={q} setQuery={set} placeholder="Search societies or administrators" />
        {all.length ? (
          <Table
            headers={['Society', 'Central office', 'Administrator', 'Modules', 'Open cases', 'Workspace']}
          >
            {all.map((s) => (
              <tr key={s.slug}>
                <td>
                  <b>{s.name}</b>
                  <small>/{s.slug}</small>
                </td>
                <td>{s.city}</td>
                <td>{s.username}</td>
                <td>
                  {s.enabled} of {codes.length}
                </td>
                <td>{s.pending}</td>
                <td>
                  <Link onClick={() => select(s.slug)}>
                    Manage <ArrowRight size={15} />
                  </Link>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No societies found.</Empty>
        )}
      </Panel>
    </>
  )
}
export function Modules({ ctx }) {
  const { data, open, pending, filter, root, go } = ctx,
    s = data.society
  const [q, set] = useState(codes.includes(filter) ? filter : ''),
    [state, choose] = useState('')
  const [range, group] = useState(groups.find((g) => filter === 'group-' + g[1]) || null)
  const rows = codes.filter(
    (c) =>
      includes(q, c, modules[c], ...Object.values(options[c] || {})) &&
      (root || s.modules[c] === 'Enabled') &&
      (!state || s.modules[c] === state) &&
      (!range || (+c >= range[1] && +c <= range[2])),
  )
  return (
    <>
      <Title action={<Tag>{rows.length} modules</Tag>}>Modules</Title>
      <Panel>
        <Toolbar placeholder="Search modules and features" query={q} setQuery={set}>
          <select
            aria-label="Module category"
            value={range?.[1] || ''}
            onChange={(e) => group(groups.find((g) => g[1] === Number(e.target.value)))}
          >
            <option value="">All categories</option>
            {groups.map(([name, id]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          {root && (
            <select value={state} aria-label="Availability" onChange={(e) => choose(e.target.value)}>
              <option value="">All states</option>
              {states.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          )}
        </Toolbar>
        {rows.length ? (
          <Table headers={['Module', 'Status', 'Open cases', 'Settings', ...(root ? ['Access'] : [])]}>
            {rows.map((code) => {
              const status = s.modules[code],
                n = pending.filter((w) => w.module === code).length
              return (
                <tr key={code}>
                  <td>
                    <div className="row">
                      <small>{code}</small>
                      <b>{modules[code]}</b>
                    </div>
                  </td>
                  <td>
                    <Tag tone={status === 'Enabled' ? 'ok' : status === 'Paused' ? 'wait' : ''}>
                      {status}
                    </Tag>
                  </td>
                  <td>{n ? <Link onClick={() => go('work', code)}>{n} open</Link> : '—'}</td>
                  <td>
                    {options[code] && status === 'Enabled' ? (
                      <Link onClick={() => open('feature', code)}>Features</Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  {root && (
                    <td>
                      {code === '01' ? (
                        <span className="inline muted">
                          <LockKeyhole size={14} />
                          Core
                        </span>
                      ) : (
                        <button
                          className="btn small"
                          aria-label={'Manage ' + modules[code]}
                          onClick={() => open('modules', code)}
                        >
                          Manage
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No matching modules.</Empty>
        )}
      </Panel>
    </>
  )
}
function WorkTable({ items, open }) {
  if (!items.length) return <Empty>No matching cases.</Empty>
  return (
    <Table headers={['Case', 'Subject', 'Module', 'Submitted', 'Status', 'Action']}>
      {items.map((w) => (
        <tr key={w.id}>
          <td>#{w.id}</td>
          <td>
            <b>{w.title}</b>
          </td>
          <td>{modules[w.module]}</td>
          <td>{date(w.submitted_at)}</td>
          <td>{w.resolved_at ? <Tag tone="ok">Resolved</Tag> : <Tag tone="wait">Open</Tag>}</td>
          <td>
            <Link onClick={() => open('case', w)}>
              View <ChevronRight size={14} />
            </Link>
          </td>
        </tr>
      ))}
    </Table>
  )
}
export function Queue({ ctx: { data, filter, open } }) {
  const focus = filter === 'approvals' ? ['07', '08', '09', '10', '11', '12'] : filter === 'complaints' ? ['26'] : null
  const [q, set] = useState(''),
    [code, choose] = useState(codes.includes(filter) ? filter : '')
  const [status, select] = useState(filter === 'all' ? 'All' : 'Open')
  const rows = data.work.filter(
    (w) =>
      (!focus || focus.includes(w.module)) &&
      (!code || w.module === code) &&
      includes(q, w.title, '#' + w.id, modules[w.module]) &&
      (status === 'All' || status === (w.resolved_at ? 'Resolved' : 'Open')),
  )
  return (
    <>
      <Title action={<Tag>{rows.length} cases</Tag>}>{filter === 'approvals' ? 'Approvals' : filter === 'complaints' ? 'Complaints' : 'Work register'}</Title>
      <Panel>
        <Toolbar query={q} setQuery={set} placeholder="Search case or subject">
          <select aria-label="Case module" value={code} onChange={(e) => choose(e.target.value)}>
            <option value="">All modules</option>
            {codes
              .filter((c) => (!focus || focus.includes(c)) && data.work.some((w) => w.module === c))
              .map((c) => (
                <option key={c} value={c}>
                  {modules[c]}
                </option>
              ))}
          </select>
          <select aria-label="Case status" value={status} onChange={(e) => select(e.target.value)}>
            {['All', 'Open', 'Resolved'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Toolbar>
        <WorkTable items={rows} open={open} />
      </Panel>
    </>
  )
}
export function Rules({ ctx: { data, open, filter } }) {
  const s = data.society,
    r = s.rules
  const desc = {
    calendar: r.calendar.days.join(', ') + ' · ' + r.calendar.open + ' – ' + r.calendar.close,
    charges: r.charges.length + ' entries · Fees, fines and deadlines',
    applications:
      r.applications.requirements.length +
      ' requirements · ' +
      r.applications.documents.length +
      ' mandatory documents',
    approvals: r.approvals.length + ' levels · Financial limits in PKR',
    complaints: r.complaints.hours + ' hours to resolve · Escalate to ' + r.complaints.officer,
    properties: r.properties.levels.join(' → '),
  }
  const disabled = (k) =>
    ['complaints', 'properties'].includes(k) && s.modules[k === 'complaints' ? '26' : '06'] !== 'Enabled'
  return (
    <>
      <Title>Operating rules</Title>
      <Panel>
        {Object.entries(ruleNames).map(([key, name]) => (
          <Line
            key={key}
            title={<b className={key === filter ? 'red' : ''}>{name}</b>}
            icon={ruleIcons[key]}
            sub={desc[key]}
            onClick={disabled(key) ? null : () => open('rule', key)}
          >
            {disabled(key) ? <Tag>Unavailable</Tag> : <span className="bare">Edit</span>}
          </Line>
        ))}
      </Panel>
    </>
  )
}
export function Administrators({ ctx: { root, open, data } }) {
  const [current, ...previous] = data.officers
  return (
    <>
      <Title>Administrators</Title>
      <Panel title="Society Super Admin" action={<Tag tone="ok">Active</Tag>}>
        <div className="profile row">
          <div className="avatar">
            <UserRound size={21} />
          </div>
          <div>
            <h3>{current.username}</h3>
            <small>
              Appointed {date(current.created_at)} ·{' '}
              <a href={'/' + data.society.slug}>/{data.society.slug}</a>
            </small>
          </div>
        </div>
        {root && (
          <div className="row wrap pad">
            <button className="btn dark" onClick={() => open('reset')}>
              <KeyRound size={17} />
              Set password
            </button>
            <button className="btn" onClick={() => open('replace')}>
              Replace administrator
            </button>
          </div>
        )}
      </Panel>
      <Panel title="Previous appointments">
        {previous.length ? (
          previous.map((a) => (
            <Line key={a.username} title={a.username} sub={date(a.created_at) + ' – ' + date(a.retired_at)}>
              <Tag>Inactive</Tag>
            </Line>
          ))
        ) : (
          <Empty>No previous appointments.</Empty>
        )}
      </Panel>
    </>
  )
}
export function HistoryList({ ctx: { data, open } }) {
  const [q, set] = useState('')
  const entries = data.history.filter((h) =>
    includes(q, h.username, h.description, h.society || 'Platform'),
  )
  return (
    <>
      <Title>Change history</Title>
      <Panel>
        <Toolbar query={q} setQuery={set} placeholder="Search changes or administrators" />
        {entries.length ? (
          <Table
            headers={['Configuration change', 'Scope', 'Administrator', 'Date and time (PKT)', 'Record']}
          >
            {entries.map((h) => (
              <tr key={h.id}>
                <td>
                  <b>{h.description}</b>
                </td>
                <td>{h.society || 'Platform'}</td>
                <td>{h.username}</td>
                <td>{stamp(h.occurred_at)}</td>
                <td>
                  <Link onClick={() => open('history', h)}>Details</Link>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No matching changes.</Empty>
        )}
      </Panel>
    </>
  )
}
export function Settings({ ctx: { data, open, root, go } }) {
  const { society: s, actor, platform } = data
  return (
    <>
      <Title>Settings</Title>
      <Panel
        title="Central office"
        action={
          <button className="btn small" onClick={() => open('profile')}>
            <Pencil size={15} />
            Edit profile
          </button>
        }
      >
        <div className="profile row">
          <Mark profile={s.profile} />
          <div>
            <h3>{s.profile.name}</h3>
            <small>
              {s.profile.address} · {s.profile.city}
            </small>
          </div>
        </div>
        <Line
          icon={MapPin}
          title={'Society path · /' + s.slug}
          sub={s.profile.phone || 'No phone registered'}
        />
        <Line
          icon={BookOpen}
          title="Operating rules"
          sub="Calendar, applications, charges and approvals"
          onClick={() => go('rules')}
        />
        <Line icon={Layers} title="Module settings" onClick={() => go('modules')} />
      </Panel>
      {root && (
        <Panel title="Platform">
          <Line
            icon={Settings2}
            title="Platform name"
            sub={platform.name}
            onClick={() => open('platform')}
          />
        </Panel>
      )}
      <Panel title="My account">
        <Line
          icon={KeyRound}
          title="Change password"
          sub={actor.username}
          onClick={() => open('password')}
        />
      </Panel>
    </>
  )
}

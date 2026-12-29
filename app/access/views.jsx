import { communityPaths } from '../../lib/catalog.mjs'
import { useState } from 'react'
import {
  Plus,
  Settings2,
  KeyRound,
  UsersRound,
  ArrowUpRight,
  ShieldCheck,
  ArrowRight,
  ContactRound,
  UserRound,
  BookOpen,
  FileText,
  LockKeyhole,
} from 'lucide-react'
import { Panel, Line, Tag, Toolbar, Table, Empty, stamp } from '../kit'
import { labels, residentServices, personnel } from '../../lib/access/policy.mjs'
import { modules } from '../../lib/catalog.mjs'

const matches = (q, ...v) => v.join(' ').toLowerCase().includes(q.trim().toLowerCase())
const money = (v) => 'Rs ' + v.toLocaleString('en-PK')
export function stateName(p) {
  return !p.issued && p.status === 'active' ? 'Unissued' : p.status[0].toUpperCase() + p.status.slice(1)
}
export function State({ person }) {
  const value = stateName(person)
  return (
    <Tag
      tone={value === 'Active' ? 'ok' : value === 'Suspended' ? 'fail' : value === 'Unissued' ? 'wait' : ''}
    >
      {value}
    </Tag>
  )
}
export function Head({ title, children }) {
  return (
    <div className="between title">
      <h1>{title}</h1>
      <div className="actions">{children}</div>
    </div>
  )
}
function Add({ action, label }) {
  return (
    <button className="btn dark" onClick={action}>
      <Plus size={17} />
      {label}
    </button>
  )
}
function Manage({ onClick, label = 'Manage' }) {
  return (
    <button className="bare" onClick={onClick}>
      {label}
      <ArrowRight size={15} />
    </button>
  )
}
function Metrics({ list }) {
  return (
    <div className="metrics panel counters">
      {list.map(([label, n, help, fn]) => (
        <button className="metric" key={label} onClick={fn}>
          <span className="stat-label wide">
            {label}
            <ArrowUpRight size={14} />
          </span>
          <b className="stat-number">{n}</b>
          <small>{help}</small>
        </button>
      ))}
    </div>
  )
}
export function Registry({ ctx, title }) {
  const { tab, data, open, can, office, enabled } = ctx,
    owners = tab === 'owners',
    workers = tab === 'employees'
  const [q, search] = useState(''),
    [state, filter] = useState('')
  const all = workers
    ? data.employees
    : data.members.filter((m) => (owners ? m.kind === 'owner' : m.kind !== 'owner'))
  const rows = all.filter(
    (p) => matches(q, p.login, p.name, p.job, labels[p.kind]) && (!state || stateName(p) === state),
  )
  const count = (s) => all.filter((p) => stateName(p) === s).length
  const owned = (p) => data.properties.filter((h) => h.holder === p.id)
  const select = (s) => {
    filter(s)
    search('')
  }
  return (
    <>
      <Head title={title}>
        {owners && office && (
          <button className="btn" onClick={() => open('numbers', 'Membership numbering')}>
            <Settings2 size={17} />
            Numbering
          </button>
        )}
        {owners && data.society.modules['07'] === 'Enabled' && can('07:View') && can('07:Create') && (
          <a className="btn dark" href={(office ? '/' + data.society.slug : '') + '#membership/new'}>
            New application
          </a>
        )}
        {workers && <Add label="Add employee" action={() => open('employee', 'Add employee')} />}
      </Head>
      <Metrics
        list={[
          [
            workers ? 'Employees' : owners ? 'Registered owners' : 'Household users',
            all.length,
            'All records',
            () => select(''),
          ],
          ['Active logins', count('Active'), 'Access granted', () => select('Active')],
          [
            owners || workers ? 'Without login' : 'Inactive',
            count(owners || workers ? 'Unissued' : 'Inactive'),
            owners || workers ? 'On file only' : 'No active property',
            () => select(owners || workers ? 'Unissued' : 'Inactive'),
          ],
          ['Suspended', count('Suspended'), 'Access on hold', () => select('Suspended')],
        ]}
      />
      <Panel>
        <Toolbar
          query={q}
          setQuery={search}
          placeholder={workers ? 'Search by name, job or employee ID' : 'Search by name or login ID'}
        >
          <select aria-label="Account status" value={state} onChange={(e) => filter(e.target.value)}>
            <option value="">All statuses</option>
            {[
              'Active',
              'Suspended',
              'Unissued',
              'Inactive',
              ...(workers ? ['Ended'] : owners ? ['Deceased'] : []),
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Toolbar>
        {rows.length ? (
          <Table
            headers={[
              'Full name',
              workers ? 'Employee ID' : owners ? 'Membership no.' : 'Login ID',
              workers ? 'Position' : owners ? 'Primary properties' : 'Account type',
              'Status',
              'Action',
            ]}
          >
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="row">
                    <span className="avatar monogram">
                      {p.name
                        .split(' ')
                        .slice(0, 2)
                        .map((a) => a[0])
                        .join('')}
                    </span>
                    <b>{p.name}</b>
                  </div>
                </td>
                <td>{p.login}</td>
                <td>{workers ? p.job : owners ? owned(p).length : labels[p.kind]}</td>
                <td>
                  <State person={p} />
                </td>
                <td>
                  <Manage onClick={() => open('person', p.name, p)} label={enabled ? 'Manage' : 'View'} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No matching accounts.</Empty>
        )}
      </Panel>
      {owners && (
        <Panel title="Sign-in pages">
          <div className="portal-links">
            {['resident', 'staff'].map((surface, i) => (
              <a
                key={surface}
                href={'/' + data.society.slug + '/' + surface}
                target="_blank"
                rel="noreferrer"
              >
                {i ? <ShieldCheck /> : <UsersRound />}
                <div>
                  <b>{i ? 'Staff portal' : 'Resident portal'}</b>
                  <small>{i ? 'Employee ID' : 'Membership number or household login ID'}</small>
                </div>
                <ArrowUpRight size={18} />
              </a>
            ))}
          </div>
        </Panel>
      )}
    </>
  )
}
export function PropertyList({ ctx, title }) {
  const { data, open, can } = ctx
  const [q, search] = useState('')
  const name = (id) => data.members.find((p) => p.id === id)?.name
  const rows = data.properties.filter((p) => matches(q, p.address, ...Object.keys(p.shares).map(name)))
  return (
    <>
      <Head title={title}>
        {can('02:Create') &&
          can('06:View') &&
          can('06:Create') &&
          data.society.modules['06'] === 'Enabled' && (
            <Add action={() => open('property', 'Link a property')} label="Link property" />
          )}
      </Head>
      <Panel>
        <Toolbar query={q} setQuery={search} placeholder="Search by address or owner" />
        {rows.length ? (
          <Table headers={['Property', 'Primary owner', 'Owners', 'Access', 'Action']}>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <b>{p.address}</b>
                </td>
                <td>{name(p.holder)}</td>
                <td>{Object.keys(p.shares).length}</td>
                <td>
                  {p.inheritance ? <Tag tone="wait">Inheritance pending</Tag> : <Tag tone="ok">Active</Tag>}
                </td>
                <td>
                  <Manage onClick={() => open('holding', 'Property access', p)} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No properties found.</Empty>
        )}
      </Panel>
      {data.transfers.length > 0 && (
        <Panel title="Handover history">
          {data.transfers.map((t) => (
            <Line
              key={t.id}
              title={data.properties.find((p) => p.id === t.property)?.address}
              sub={stamp(t.at) + ' · ' + name(t.original.holder) + ' → ' + name(t.resulting.holder)}
            >
              <Tag>{t.event}</Tag>
            </Line>
          ))}
        </Panel>
      )}
    </>
  )
}
export function Roles({ ctx: { data, open }, title }) {
  return (
    <>
      <Head title={title}>
        <Add label="Create role" action={() => open('role', 'Create role')} />
      </Head>
      <Panel>
        {data.roles.length ? (
          <Table headers={['Role', 'Permissions', 'Assigned accounts', 'Action']}>
            {data.roles.map((r) => (
              <tr key={r.id}>
                <td>
                  <b>{r.name}</b>
                </td>
                <td>{r.permissions.length}</td>
                <td>{data.employees.filter((e) => e.roles.includes(r.id)).length}</td>
                <td>
                  <Manage label="Edit" onClick={() => open('role', 'Edit role', r)} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No roles yet.</Empty>
        )}
      </Panel>
    </>
  )
}
export function Tasks({ ctx: { data, open, actor }, title }) {
  const [q, search] = useState(''),
    [filter, choose] = useState('')
  const rows = data.work.filter(
    (w) =>
      matches(q, w.title, w.assignee, w.department, modules[w.module]) &&
      (!filter ||
        (filter === 'mine'
          ? w.assigned_to === actor.id
          : filter === 'queue'
            ? !w.assigned_to && !w.escalated
            : w.escalated)),
  )
  return (
    <>
      <Head title={title} />
      <Panel>
        <Toolbar query={q} setQuery={search} placeholder="Search open work">
          <select aria-label="Queue" value={filter} onChange={(e) => choose(e.target.value)}>
            <option value="">All work</option>
            <option value="queue">Unassigned</option>
            {!actor.super && <option value="mine">Assigned to me</option>}
            <option value="escalated">Escalated</option>
          </select>
        </Toolbar>
        {rows.length ? (
          <Table headers={['Case', 'Department', 'Assignment', 'Stage', 'Action']}>
            {rows.map((w) => (
              <tr key={w.id}>
                <td>
                  <b>{w.title}</b>
                  <small>
                    #{w.id} · {modules[w.module]}
                  </small>
                </td>
                <td>{w.department}</td>
                <td>{w.escalated ? 'Society Super Admin' : w.assignee || 'Unassigned'}</td>
                <td>
                  <Tag tone={w.approval ? 'wait' : ''}>{w.approval ? 'Approval' : 'Open'}</Tag>
                </td>
                <td>
                  <Manage label="View" onClick={() => open('task', 'Work assignment', w)} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No work in this queue.</Empty>
        )}
      </Panel>
    </>
  )
}
export function Log({ ctx: { data }, title }) {
  return (
    <>
      <Head title={title} />
      <Panel>
        {data.log.length ? (
          <Table headers={['Event', 'Administrator', 'Account', 'Date and time (PKT)']}>
            {data.log.map((v, i) => (
              <tr key={i}>
                <td>{v.event}</td>
                <td>{v.actor}</td>
                <td>{v.login}</td>
                <td>{stamp(v.at)}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No account changes to display.</Empty>
        )}
      </Panel>
    </>
  )
}
function local(ctx) {
  const at = (r) => r.property === ctx.property?.id
  return {
    links: ctx.data.links.filter((l) => at(l) && l.state !== 'ended'),
    records: ctx.data.records.filter(at),
  }
}
export function Home({ ctx }) {
  const { actor, property, owner, open, data, go } = ctx
  const { links, records } = local(ctx)
  const family = links.filter((l) => l.kind === 'family'),
    renters = links.filter((l) => l.kind === 'renter')
  const bills = records.filter((r) => r.kind === 'Bill')
  const pending = links.filter((l) => ['confirm', 'vacated'].includes(l.state))
  const services = Object.entries(residentServices).filter(([k]) => data.society.modules[k] === 'Enabled')
  return (
    <>
      <Head title={property?.address || 'My property'}>
        <Tag tone="ok">{labels[actor.kind]}</Tag>
      </Head>
      {property?.inheritance && (
        <div className="notice">Inheritance is pending. Your existing access continues.</div>
      )}
      {pending.length > 0 && (
        <Panel title="Needs attention">
          {pending.map((l) => (
            <Line
              key={l.id}
              title={l.name}
              sub={l.state === 'vacated' ? 'Pending closure' : 'Awaiting owner confirmation'}
              onClick={owner ? () => open('link', l.name, l) : null}
            />
          ))}
        </Panel>
      )}
      {owner && (
        <Metrics
          list={[
            [
              'My properties',
              data.properties.length,
              'Switch in the header',
              () => open('switch', 'Select a property'),
            ],
            ['Family members', family.length, 'At this property', () => go('family')],
            ['Renters', renters.length, 'Whole property or portion', () => go('rentals')],
            ['Activity', records.length, 'Household records', () => go('activity')],
          ]}
        />
      )}
      <div className="homegrid">
        <Panel title="Recent activity" action={<Manage label="View all" onClick={() => go('activity')} />}>
          {records.slice(0, 5).map((r) => (
            <Line
              key={r.id}
              icon={FileText}
              title={r.title}
              sub={r.kind}
              onClick={() => open('detail', 'Activity details', r)}
            >
              <Tag>{r.status}</Tag>
            </Line>
          ))}
          {!records.length && <Empty>No activity at this property.</Empty>}
        </Panel>
        <div className="stack">
          <Panel title="Account access">
            <Line
              icon={UserRound}
              title={actor.name}
              sub={'Login ID · ' + actor.login}
              onClick={() => go('profile')}
            />
            {!owner && links[0] && (
              <Line
                title={links[0].portion || 'Whole property'}
                sub={links[0].state === 'vacated' ? 'Entry suspended' : labels[actor.kind]}
              />
            )}
            {data.society.modules['20'] === 'Enabled' && (
              <Line
                icon={BookOpen}
                title={money(bills.reduce((n, r) => n + r.charge - r.paid, 0))}
                sub={actor.kind === 'renter' ? 'Assigned outstanding bills' : 'Property balance'}
                onClick={() => go('activity')}
              />
            )}
          </Panel>
          <Panel title="Included services">
            <div className="service-list">
              {services.map(([code, name]) => (
                <div key={code}>
                  <ShieldCheck size={15} />
                  {communityPaths[code] ? <a href={'#' + communityPaths[code]}>{name}</a> : name}
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </>
  )
}
export function Household({ ctx, title }) {
  const { tab, open, data, property } = ctx,
    family = tab === 'family'
  const rows = data.links.filter((l) => l.property === property?.id && (l.kind === 'family') === family)
  return (
    <>
      <Head title={title}>
        <Add
          label={family ? 'Add family member' : 'Add renter'}
          action={() => open(family ? 'family' : 'renter', family ? 'Add family member' : 'Add renter')}
        />
      </Head>
      <Panel title={property?.address}>
        {rows.length ? (
          <Table headers={['Full name', 'Login ID', family ? 'Access' : 'Portion', 'Status', 'Action']}>
            {rows.map((l) => (
              <tr key={l.id}>
                <td>
                  <b>{l.name}</b>
                </td>
                <td>{l.login}</td>
                <td>{family ? 'Household' : l.portion || 'Whole property'}</td>
                <td>
                  <Tag tone={l.state === 'active' && l.status === 'active' ? 'ok' : 'wait'}>
                    {{ confirm: 'Awaiting confirmation', vacated: 'Pending closure', ended: 'Ended' }[
                      l.state
                    ] || stateName({ ...l, issued: true })}
                  </Tag>
                </td>
                <td>
                  <Manage onClick={() => open('link', l.name, l)} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No {family ? 'family members' : 'renters'} on this property.</Empty>
        )}
      </Panel>
    </>
  )
}
export function Activity({ ctx, title }) {
  const { records } = local(ctx)
  const [q, search] = useState('')
  const shown = records.filter((r) => matches(q, r.kind, r.creator, r.title))
  return (
    <>
      <Head title={title}>
        <Add label="New request" action={() => ctx.open('record', 'New request')} />
      </Head>
      <Panel>
        <Toolbar query={q} setQuery={search} placeholder="Search this property" />
        {shown.length ? (
          <Table headers={['Description', 'Type', 'Created by', 'Status', 'Action']}>
            {shown.map((r) => (
              <tr key={r.id}>
                <td>
                  <b>{r.title}</b>
                </td>
                <td>{r.kind}</td>
                <td>{r.creator}</td>
                <td>
                  <Tag>{r.kind === 'Bill' ? money(r.charge - r.paid) : r.status}</Tag>
                </td>
                <td>
                  <Manage label="View" onClick={() => ctx.open('detail', 'Activity details', r)} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No matching activity.</Empty>
        )}
      </Panel>
    </>
  )
}
export function Profile({ ctx: { actor, open, owner, data }, title }) {
  return (
    <>
      <Head title={title} />
      <Panel>
        <Line title={actor.name} icon={UserRound} sub={labels[actor.kind] + ' · ' + actor.login} />
        <Line
          title="Change password"
          icon={KeyRound}
          sub="Sign out on all devices"
          onClick={() => open('change', 'Change password')}
        />
        {owner && (
          <Line
            title={actor.email || 'Add an email address'}
            sub={
              actor.verified
                ? 'Verified'
                : data.email
                  ? 'Verification required'
                  : 'Email delivery unavailable · Contact the office for recovery'
            }
            onClick={data.email ? () => open('email', 'Verify email', actor) : null}
          />
        )}
        {!owner && (
          <Line
            title="Password recovery"
            sub={
              personnel.includes(actor.kind)
                ? 'Contact your authorized administrator.'
                : 'Ask your property owner or the society office.'
            }
          />
        )}
      </Panel>
    </>
  )
}

export function Requests({ ctx: { data, open }, title }) {
  const [q, search] = useState('')
  const rows = data.requests.filter((p) => matches(q, p.address, p.title, p.creator, p.kind))
  return (
    <>
      <Head title={title} />
      <Panel title="Payment verification">
        {data.payments.length ? (
          <Table headers={['Property', 'Submitted by', 'Reference', 'Amount', 'Status', 'Action']}>
            {data.payments.map((p) => (
              <tr key={p.id}>
                <td>{p.address}</td>
                <td>{p.creator}</td>
                <td>{p.reference}</td>
                <td>{money(p.amount)}</td>
                <td>
                  <Tag tone={p.status === 'Verified' ? 'ok' : 'wait'}>{p.status}</Tag>
                </td>
                <td>
                  <Manage label="View" onClick={() => open('reviewPayment', 'Payment details', p)} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No payment submissions.</Empty>
        )}
      </Panel>
      <Panel title="Open requests">
        <Toolbar query={q} setQuery={search} placeholder="Search requests or properties" />
        {rows.length ? (
          <Table headers={['Request', 'Address', 'From', 'Type', 'Action']}>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <b>{r.title}</b>
                </td>
                <td>{r.address}</td>
                <td>{r.creator}</td>
                <td>{r.kind}</td>
                <td>
                  <Manage label="View" onClick={() => open('closeRequest', 'Review request', r)} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No open requests.</Empty>
        )}
      </Panel>
    </>
  )
}

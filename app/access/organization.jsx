import { useState } from 'react'
import {
  Plus,
  Network,
  ArrowUpRight,
  Settings2,
  UsersRound,
  Workflow,
  Inbox,
  ClipboardCheck,
  Bell,
  CalendarClock,
  CornerDownRight,
  ArrowRight,
} from 'lucide-react'
import { Panel, Toolbar, Line, Table, Tag, Empty, stamp } from '../kit'
import { Head, Tasks } from './views'
import { leading, officeName, includesDept } from '../../lib/org/options.mjs'
import { codes, modules } from '../../lib/catalog.mjs'
const matches = (q, ...values) => values.join(' ').toLowerCase().includes(q.trim().toLowerCase())
const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's')
export const person = (o, id) =>
  o.directory.find((p) => p.id === id)?.name || (id ? 'Former employee' : officeName)
export const dept = (o, id) => o.teams.find((d) => d.id === id)
export const activeTeams = (o) => o.teams.filter((d) => d.state === 'Active')
export const officer = (o, d) => person(o, d.cover?.started ? d.cover.id : d.head)
export function OrgAlerts({ ctx: { data, actor, save, open } }) {
  const o = data.org
  const appointments = o.teams.filter(
    (d) => d.state !== 'Archived' && d.cover?.started && [d.head, d.cover.id].includes(actor.id),
  )
  return (
    <>
      {appointments.map((d) => (
        <div key={d.id} className="org-callout">
          <CalendarClock />
          <div className="grow">
            <b>{d.name}</b>
            <small>
              {d.head === actor.id
                ? person(o, d.cover.id) + ' is covering your duties.'
                : 'You are covering ' + person(o, d.head) + '.'}{' '}
              {d.cover.extended ? 'Extended until return.' : 'Scheduled through ' + d.cover.end + '.'}
            </small>
          </div>
          {d.head === actor.id && (
            <button className="btn" onClick={() => open('orgReturn', 'Return to duty', d)}>
              Return to duty
            </button>
          )}
        </div>
      ))}
      {o.notices.length > 0 && (
        <div className="org-callout">
          <Bell size={19} />
          <div className="grow">
            <b>{count(o.notices.length, 'department notice')}</b>
            {o.notices.map((n) => (
              <small key={n.id}>{n.message}</small>
            ))}
          </div>
          <button className="bare" onClick={() => save('orgRead')}>
            Mark as read
          </button>
        </div>
      )}
    </>
  )
}
export function Organization({ ctx }) {
  const { data, actor, open, office } = ctx,
    o = data.org
  const [tab, select] = useState('Departments'),
    [q, search] = useState('')
  const rows = o.teams.filter((d) => d.state !== 'Archived')
  const leader = rows.some((d) => leading(actor, d))
  const vacant = rows.filter((d) => !d.head).length
  const filtered = o.teams.filter(
    (d) =>
      (tab === 'Archive') === (d.state === 'Archived') &&
      matches(q, d.name, person(o, d.head), ...d.units.map((u) => u.name)),
  )
  const staff = o.directory.filter((p) =>
    matches(q, p.name, p.login, p.job, dept(o, o.staff[p.id].primary).name),
  )
  const rules = o.routes.filter((r) =>
    matches(q, r.name, r.keyword, dept(o, r.department).name, modules[r.module]),
  )
  const tabs = ['Departments', 'People', 'Routing', ...(office ? ['Archive', 'History'] : [])]
  return (
    <>
      <Head title="Departments & organization">
        {office && o.ready && (
          <button className="btn" onClick={() => open('orgPolicy', 'Assignment settings')}>
            <Settings2 size={16} />
            Settings
          </button>
        )}
        {office && !o.ready ? (
          <button className="btn dark" onClick={() => open('orgSetup', 'Set up departments')}>
            <Network size={16} />
            Choose templates
          </button>
        ) : tab === 'Departments' && office ? (
          <button className="btn dark" onClick={() => open('orgDepartment', 'New department')}>
            <Plus size={18} />
            New department
          </button>
        ) : tab === 'Routing' && leader ? (
          <button className="btn dark" onClick={() => open('orgRule', 'New routing rule')}>
            <Plus size={18} />
            New rule
          </button>
        ) : null}
      </Head>
      {!o.ready && office && (
        <div className="org-callout">
          <Network />
          <div>
            <b>Start with General or choose a department structure</b>
            <small>
              Choose templates before customizing the organization. Leave the selection empty for one
              central team.
            </small>
          </div>
        </div>
      )}
      <div className="org-metrics">
        {[
          [
            Network,
            rows.length,
            'Departments',
            vacant ? count(vacant, 'interim lead') : 'All heads appointed',
            'Departments',
          ],
          [
            UsersRound,
            o.directory.length,
            'Employees',
            count(rows.flatMap((d) => d.units).length, 'subdepartment'),
            'People',
          ],
          [Workflow, o.routes.length, 'Routing rules', 'Default · ' + dept(o, o.defaultId).name, 'Routing'],
          [
            Inbox,
            data.work.length,
            'Open cases',
            count(data.work.filter((w) => w.approval).length, 'pending approval'),
            'work',
          ],
        ].map(([Icon, n, title, sub, t]) => (
          <button
            key={title}
            onClick={() => {
              search('')
              t === 'work' ? ctx.go('work') : select(t)
            }}
          >
            <span className="between">
              {title}
              <Icon size={19} />
            </span>
            <strong>{n}</strong>
            <small>{sub}</small>
          </button>
        ))}
      </div>
      <Panel>
        <div className="org-tabs">
          {tabs.map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                select(t)
                search('')
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {tab !== 'History' && (
          <Toolbar
            query={q}
            setQuery={search}
            placeholder={
              tab === 'Routing'
                ? 'Search categories or rules'
                : tab === 'People'
                  ? 'Search employees'
                  : 'Search departments or heads'
            }
          >
            {tab === 'People' && ctx.data.manage && (
              <button className="bare" onClick={() => ctx.go('employees')}>
                Employee register <ArrowUpRight size={16} />
              </button>
            )}
          </Toolbar>
        )}
        {['Departments', 'Archive'].includes(tab) ? (
          filtered.length ? (
            <Table
              headers={[
                'Department',
                'Department head',
                'Staff',
                'Assignment',
                tab === 'Archive' ? 'Archived' : 'Open cases',
                'Action',
              ]}
            >
              {filtered.map((d) => (
                <tr key={d.id}>
                  <td>
                    <b>{d.name}</b>
                    <small>
                      {d.id === o.defaultId ? 'Default · ' : d.state === 'Retiring' ? 'Retiring · ' : ''}
                      {count(d.units.length, 'subdepartment')}
                    </small>
                  </td>
                  <td>
                    {d.state === 'Archived' ? person(o, d.head) : officer(o, d)}
                    <small>{d.cover?.started ? 'Acting head' : !d.head ? 'Interim oversight' : null}</small>
                  </td>
                  <td>
                    {d.state === 'Archived'
                      ? '—'
                      : o.directory.filter((p) => includesDept(o.staff[p.id], d.id)).length}
                  </td>
                  <td>{d.method}</td>
                  <td>
                    {d.state === 'Archived' ? (
                      d.archivedOn
                    ) : (
                      <button className="bare" onClick={() => ctx.queue(d.id)}>
                        {data.work.filter((w) => w.department_id === d.id).length}
                        <ArrowUpRight size={14} />
                      </button>
                    )}
                  </td>
                  <td>
                    <button className="btn small" onClick={() => open('orgDetail', d.name, d)}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>{tab === 'Archive' ? 'No archived departments.' : 'No matching departments.'}</Empty>
          )
        ) : tab === 'People' ? (
          staff.length ? (
            <Table headers={['Employee', 'Primary department', 'Reports to', 'Additional teams', 'Action']}>
              {staff.map((p) => {
                const a = o.staff[p.id],
                  d = dept(o, a.primary)
                return (
                  <tr key={p.id}>
                    <td>
                      <b>{p.name}</b>
                      <small>
                        {p.login} · {p.job}
                      </small>
                    </td>
                    <td>
                      {d.name}
                      <small>{a.availability}</small>
                    </td>
                    <td>
                      {d.head === p.id || (d.cover?.id === p.id && d.cover.started)
                        ? officeName
                        : officer(o, d)}
                    </td>
                    <td>{a.additional.map((id) => dept(o, id).name).join(', ') || '—'}</td>
                    <td>
                      <button className="btn small" onClick={() => open('orgStaff', p.name, p)}>
                        {office ? 'Manage' : 'View'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </Table>
          ) : (
            <Empty>No matching employees.</Empty>
          )
        ) : tab === 'Routing' ? (
          <>
            <div className="org-help">
              A selected category takes priority. Otherwise the longest matching text wins, then the module
              default. Unmatched requests go to <b>{dept(o, o.defaultId).name}</b>.
            </div>
            {rules.length ? (
              <Table headers={['Category', 'Match text', 'Destination', 'Approval steps', 'Action']}>
                {rules.map((r) => {
                  const d = dept(o, r.department)
                  return (
                    <tr key={r.id}>
                      <td>
                        <b>{r.name}</b>
                        <small>{modules[r.module]}</small>
                      </td>
                      <td>{r.keyword || 'Module default'}</td>
                      <td>
                        {d.state === 'Active' ? d.name : dept(o, o.defaultId).name}
                        <small>
                          {d.state === 'Active' ? d.units.find((u) => u.id === r.unit)?.name : 'Redirected'}
                        </small>
                      </td>
                      <td>{r.steps.join(' → ') || 'No approval'}</td>
                      <td>
                        {leading(actor, d) && d.state === 'Active' ? (
                          <button
                            className="btn small"
                            onClick={() => open('orgRule', 'Edit routing rule', r)}
                          >
                            Edit
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </Table>
            ) : (
              <Empty>No matching rules.</Empty>
            )}
          </>
        ) : o.history.length ? (
          <Table headers={['Change', 'Changed by', 'Date and time (PKT)']}>
            {o.history.map((h, i) => (
              <tr key={i}>
                <td>{h.event}</td>
                <td>{h.actor}</td>
                <td>{stamp(h.occurred_at)}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Department changes will appear here.</Empty>
        )}
      </Panel>
    </>
  )
}

export function WorkQueue({ ctx, title }) {
  const { data, open, actor, can } = ctx,
    o = data.org
  const [q, search] = useState(''),
    [filter, setFilter] = useState(''),
    [id, setDept] = useState(ctx.queueId || ''),
    [unit, setUnit] = useState('')
  if (!o) return <Tasks ctx={ctx} title={title} />
  const closed = filter === 'closed'
  const list = (closed ? data.closed : data.work).filter(
    (w) =>
      (!id || w.department_id === id) &&
      (!unit || w.unit_id === unit) &&
      matches(
        q,
        w.title,
        w.id,
        w.assignee,
        w.address,
        w.department,
        w.routing.category,
        modules[w.module],
      ) &&
      (!filter ||
        closed ||
        (filter === 'mine'
          ? w.assigned_to === actor.id || w.actors?.includes(actor.id)
          : filter === 'queue'
            ? !w.assigned_to && !w.escalated
            : filter === 'approvals'
              ? w.approval
              : w.escalated)),
  )
  return (
    <>
      <Head title={title}>
        {codes.some(
          (m) =>
            m !== '01' && data.society.modules[m] === 'Enabled' && can(m + ':Create') && can(m + ':View'),
        ) && (
          <button className="btn dark" onClick={() => open('orgSubmit', 'New case')}>
            <Plus size={16} />
            New case
          </button>
        )}
      </Head>
      <Panel>
        <Toolbar query={q} setQuery={search} placeholder="Search cases">
          <select
            aria-label="Department"
            value={id}
            onChange={(e) => {
              setDept(e.target.value)
              setUnit('')
            }}
          >
            <option value="">All departments</option>
            {o.teams
              .filter((d) => closed || d.state !== 'Archived')
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
          {id && (
            <select aria-label="Subdepartment" value={unit} onChange={(e) => setUnit(e.target.value)}>
              <option value="">All subdepartments</option>
              {dept(o, id).units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Queue"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              if (dept(o, id)?.state === 'Archived') {
                setUnit('')
                setDept('')
              }
            }}
          >
            <option value="">All open work</option>
            {!actor.super && <option value="mine">Assigned to me</option>}
            <option value="queue">Unassigned</option>
            <option value="approvals">Approvals</option>
            <option value="escalated">Escalated</option>
            <option value="closed">Closed cases</option>
          </select>
        </Toolbar>
        {list.length ? (
          <Table headers={['Case', 'Department', 'Assignment', 'Stage', 'Action']}>
            {list.map((w) => (
              <tr key={w.id}>
                <td>
                  <b>{w.title}</b>
                  <small>
                    #{w.id} · {w.routing.category}
                  </small>
                </td>
                <td>
                  {w.department}
                  <small>{w.routing.unit}</small>
                </td>
                <td>
                  {w.escalated ? officeName : w.assignee || 'Unassigned'}
                  <small>{w.actors?.length > 1 ? 'Shared approval' : w.step}</small>
                </td>
                <td>
                  <Tag tone={closed ? 'ok' : w.approval ? 'wait' : ''}>
                    {closed ? 'Closed' : w.approval ? 'Approval' : w.stage}
                  </Tag>
                </td>
                <td>
                  <button className="btn small" onClick={() => open('orgCase', 'Case #' + w.id, w)}>
                    View
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No matching cases in this queue.</Empty>
        )}
      </Panel>
    </>
  )
}

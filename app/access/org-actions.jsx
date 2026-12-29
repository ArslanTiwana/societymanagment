import { useState } from 'react'
import { ArrowRight, ArrowDownRight, Network, Plus, CalendarClock } from 'lucide-react'
import { Form, Field, Tag, Panel, Line, Empty, stamp } from '../kit'
import {
  templates,
  leading,
  officeName,
  methods,
  stages,
  availability,
  levels,
  includesDept,
} from '../../lib/org/options.mjs'
import { codes, modules } from '../../lib/catalog.mjs'
import { dept, person, officer, activeTeams } from './organization'

function Options({ label, items, empty, ...props }) {
  return (
    <label className="field">
      {label}
      <select {...props}>
        {empty && <option value="">{empty}</option>}
        {items.map((i) =>
          typeof i === 'string' ? (
            <option key={i}>{i}</option>
          ) : (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ),
        )}
      </select>
    </label>
  )
}
function Checks({ items, values, set }) {
  return (
    <div className="org-options">
      {items.map((i) => {
        const id = i.id || i,
          name = i.name || i
        return (
          <label className="choice" key={id}>
            <input
              type="checkbox"
              checked={values.includes(id)}
              onChange={(e) => set(e.target.checked ? [...values, id] : values.filter((k) => k !== id))}
            />
            {name}
          </label>
        )
      })}
    </div>
  )
}
function Action({ children, click, danger = false }) {
  return (
    <button type="button" className={'btn ' + (danger ? 'warn' : '')} onClick={click}>
      {children}
    </button>
  )
}
function Department({ ctx, d }) {
  const {
    data: { org: o, work },
    actor,
    office,
    open,
    queue,
  } = ctx
  const lead = leading(actor, d),
    archived = d.state === 'Archived',
    retiring = d.state === 'Retiring'
  const count = work.filter((w) => w.department_id === d.id).length
  const staff = o.directory.filter((p) => includesDept(o.staff[p.id], d.id))
  return (
    <div className="stack pad">
      <div className="row wrap">
        <Tag tone={retiring ? 'wait' : 'ok'}>{d.state}</Tag>
        {o.defaultId === d.id && <Tag>Default</Tag>}
        <small>{d.method}</small>
      </div>
      <Panel title="Reporting line">
        <Line title={officeName} sub="Society office" icon={Network} />
        <Line
          title={person(o, d.head)}
          sub={d.head ? 'Department head' : 'Interim oversight'}
          icon={ArrowDownRight}
        />
        {d.cover && (
          <Line
            title={person(o, d.cover.id)}
            sub={
              (d.cover.started ? 'Acting' : 'Scheduled') +
              ' · ' +
              d.cover.start +
              ' to ' +
              d.cover.end +
              (d.cover.extended ? ' · Extended' : '')
            }
            icon={CalendarClock}
          />
        )}
      </Panel>
      {!archived && (
        <>
          <Action click={() => queue(d.id)}>
            Open work queue ({count}) <ArrowRight size={16} />
          </Action>
          {office && !retiring && (
            <Action click={() => open('orgDepartment', 'Edit department', d)}>
              Edit department & head
            </Action>
          )}
          {office && d.head && !d.cover && (
            <Action click={() => open('orgCover', 'Appoint acting head', d)}>Appoint acting head</Action>
          )}
          {office && d.cover && !d.cover.started && (
            <Action click={() => open('orgCancelCover', 'Cancel appointment', d)}>
              Cancel scheduled appointment
            </Action>
          )}
        </>
      )}
      <Panel
        title="Subdepartments"
        action={
          office &&
          !archived &&
          !retiring && (
            <button className="bare" onClick={() => open('orgUnit', 'Add subdepartment', { d })}>
              <Plus size={15} />
              Add
            </button>
          )
        }
      >
        {!d.units.length && <Empty>No subdepartments.</Empty>}
        {d.units.map((u) => (
          <Line
            key={u.id}
            title={u.name}
            sub={
              archived
                ? u.movedTo
                  ? 'Moved to ' + dept(o, u.movedTo).name
                  : 'Archived'
                : u.away
                  ? 'Away · ' + (d.cover?.started ? officeName : officer(o, d)) + ' covering'
                  : u.supervisor
                    ? person(o, u.supervisor)
                    : 'No supervisor · ' + officer(o, d) + ' covers'
            }
          >
            {!archived && (lead || actor.id === u.supervisor) && (
              <button className="bare" onClick={() => open('orgUnit', u.name, { d, u })}>
                Manage
              </button>
            )}
          </Line>
        ))}
      </Panel>
      {!archived && (
        <Panel title="Assigned employees">
          {staff.map((p) => (
            <Line
              key={p.id}
              title={p.name}
              sub={o.staff[p.id].primary === d.id ? 'Primary department' : 'Additional team'}
              onClick={() => open('orgStaff', p.name, p)}
            />
          ))}
          {!staff.length && <Empty>No employees assigned.</Empty>}
        </Panel>
      )}
      {office &&
        !archived &&
        (retiring ? (
          <>
            <small>
              New requests are redirected to {dept(o, o.defaultId).name}. Finish open work before archiving.
            </small>
            <Action click={() => ctx.save('orgResume', { department: d.id })}>Resume intake</Action>
            {!count && (
              <Action danger click={() => open('orgArchive', 'Archive department', d)}>
                Complete archive
              </Action>
            )}
          </>
        ) : activeTeams(o).length > 1 ? (
          <Action danger click={() => open('orgPrepare', 'Prepare for archive', d)}>
            Prepare for archive
          </Action>
        ) : null)}
    </div>
  )
}
function Staff({ ctx, p, form }) {
  const {
      data: { org: o },
      office,
    } = ctx,
    a = o.staff[p.id]
  const [primary, first] = useState(a.primary),
    [extra, more] = useState(a.additional),
    [units, setUnits] = useState(a.units),
    [skills, setSkills] = useState(a.skills)
  const all = activeTeams(o)
  const selected = all.filter((d) => d.id === primary || extra.includes(d.id))
  const areas = selected.flatMap((d) => d.units.map((u) => ({ ...u, name: d.name + ' · ' + u.name })))
  const categories = o.routes.filter((r) => selected.some((d) => d.id === r.department))
  const reports = (
    <Panel title="Reporting responsibilities">
      {o.teams
        .filter((d) => d.state !== 'Archived')
        .map((d) => {
          const lead = leading(p, d)
          const posts = d.units.filter((u) => u.supervisor === p.id)
          return (
            <div key={d.id}>
              {(includesDept(a, d.id) || lead) && (
                <Line
                  title={d.name}
                  sub={
                    (lead ? 'Head · ' : a.primary === d.id ? 'Primary · ' : 'Additional · ') +
                    'Reports to ' +
                    (lead ? officeName : officer(o, d))
                  }
                />
              )}
              {posts.map((u) => (
                <Line
                  key={u.id}
                  title={u.name}
                  sub={'Supervisor · Reports to ' + (lead ? officeName : officer(o, d))}
                />
              ))}
            </div>
          )
        })}
    </Panel>
  )
  if (!office)
    return (
      <div className="stack pad">
        {reports}
        {a.limit != null && <small>Personal approval limit · Rs {a.limit.toLocaleString()}</small>}
      </div>
    )
  return (
    <Form
      {...form}
      onSave={(f) =>
        ctx.save('orgStaff', {
          id: p.id,
          primary,
          additional: extra.filter((k) => k !== primary && all.some((t) => t.id === k)),
          units: units.filter((k) => areas.some((u) => u.id === k)),
          skills: skills.filter((k) => categories.some((r) => r.id === k)),
          limit: Number(f.limit),
          availability: f.availability,
        })
      }
    >
      {reports}
      <Options
        label="Primary department"
        items={all}
        required
        value={primary}
        empty="Select department"
        onChange={(e) => first(e.target.value)}
      />
      <h3>Additional departments</h3>
      <Checks values={extra} set={more} items={all.filter((d) => d.id !== primary)} />
      {areas.length > 0 && (
        <>
          <h3>Subdepartment assignments</h3>
          <Checks values={units} set={setUnits} items={areas} />
        </>
      )}
      {categories.length > 0 && (
        <>
          <h3>Specializations</h3>
          <small>Leave empty to accept all matching categories within assigned teams.</small>
          <Checks values={skills} set={setSkills} items={categories} />
        </>
      )}
      <Options
        label="Work availability"
        name="availability"
        items={availability}
        defaultValue={a.availability}
      />
      <Field
        type="number"
        min="0"
        step="1"
        label="Financial approval limit (PKR)"
        name="limit"
        defaultValue={a.limit}
      />
    </Form>
  )
}
function Intake({ ctx, p, form, op }) {
  const {
    actor,
    can,
    data: { org: o, society },
  } = ctx
  const rule = op === 'orgRule'
  const teams = activeTeams(o).filter((d) => leading(actor, d))
  const list = codes
    .filter(
      (m) =>
        m !== '01' &&
        society.modules[m] === 'Enabled' &&
        (rule || (can(m + ':Create') && can(m + ':View'))),
    )
    .map((id) => ({ id, name: modules[id] }))
  const [id, set] = useState(p.department || teams[0]?.id),
    [module, change] = useState(p.module || list[0]?.id),
    [steps, order] = useState(p.steps || [])
  return (
    <Form
      {...form}
      label={rule ? 'Save rule' : 'Open case'}
      onSave={(f) =>
        ctx.save(op, {
          ...f,
          module,
          ...(rule ? { steps, id: p.id, department: id } : { amount: Number(f.amount) }),
        })
      }
    >
      {rule ? (
        <Field label="Category name" name="name" defaultValue={p.name} maxLength="70" />
      ) : (
        <Field label="Case title" name="title" maxLength="150" />
      )}
      <Options
        label="Module"
        required
        value={module}
        onChange={(e) => change(e.target.value)}
        items={list}
      />
      {rule ? (
        <>
          <Field
            label="Match text"
            name="keyword"
            defaultValue={p.keyword}
            required={false}
            hint="Matches the request type or title. Leave empty to handle all other cases in this module."
          />
          <Options
            label="Department"
            required
            items={teams}
            value={id}
            onChange={(e) => set(e.target.value)}
          />
          <Options
            key={id}
            label="Subdepartment"
            name="unit"
            items={dept(o, id)?.units || []}
            empty="Whole department"
            defaultValue={p.department === id ? p.unit || '' : ''}
          />
          <h3>Required approvals</h3>
          <small>
            Checked levels run in the order shown. Without any checks, cases enter the work queue for
            assignment.
          </small>
          <Checks values={steps} set={order} items={levels} />
          {p.id && (
            <Action danger click={() => ctx.open('orgRemove', 'Retire rule', p)}>
              Retire rule
            </Action>
          )}
        </>
      ) : (
        <>
          <Options
            label="Category"
            items={o.routes.filter((r) => r.module === module)}
            key={module}
            empty="Route automatically"
            name="rule"
          />
          <Field
            label="Amount for approval (PKR)"
            name="amount"
            type="number"
            min="0"
            step="1"
            defaultValue={0}
          />
        </>
      )}
    </Form>
  )
}
function Case({ ctx, p }) {
  const { open, can, data, save, actor } = ctx
  const routing = p.routing
  const approval = routing.steps?.length > 0
  const allow = p.approve || p.reject
  return (
    <div className="stack pad">
      <div>
        <h3>{p.title}</h3>
        <small>
          {modules[p.module]} · {stamp(p.submitted_at)}
        </small>
      </div>
      <Panel>
        <Line
          title={p.department}
          sub={[routing.category, routing.unit, p.address].filter(Boolean).join(' · ')}
        />
        <Line
          title={p.escalated ? officeName : p.assignee || 'Unassigned'}
          sub={p.resolved_at ? 'Closed' : p.step || p.stage}
        />
        {routing.amount > 0 && (
          <Line title={'Rs ' + routing.amount.toLocaleString()} sub="Requested amount" />
        )}
      </Panel>
      {approval && !p.membership_id && (
        <Panel title="Approval path">
          {routing.steps.map((step, i) => {
            const decision = routing.decisions.find((d) => d.steps.includes(step))
            return (
              <Line
                key={step}
                title={step}
                sub={
                  decision
                    ? decision.actor + ' · ' + decision.note
                    : p.actors?.length > 1 && i === routing.index
                      ? 'Either head can decide'
                      : null
                }
              >
                <Tag tone={decision ? 'ok' : i === routing.index ? 'wait' : ''}>
                  {decision?.action ||
                    (p.resolved_at ? 'Skipped' : i === routing.index ? 'Current' : 'Pending')}
                </Tag>
              </Line>
            )
          })}
        </Panel>
      )}
      {p.membership_id && !p.resolved_at ? (
        <a
          className="btn dark"
          href={(ctx.office ? '/' + data.society.slug : '') + '#membership/' + p.membership_id}
        >
          Review membership
        </a>
      ) : p.resolved_at ? (
        <Line title={p.resolution} sub={stamp(p.resolved_at)} />
      ) : (
        <>
          {p.claim && <Action click={() => save('orgClaim', { id: p.id })}>Assign to me</Action>}
          {data.assign && !approval && !p.escalated && (
            <Action click={() => open('assignTask', 'Assign work', p)}>Assign work</Action>
          )}
          {!p.approval && can(p.module + ':Edit') && (
            <>
              <Action click={() => open('orgProgress', 'Update progress', p)}>Update progress</Action>
              <Action click={() => open('decide', 'Resolve work', p)}>Resolve work</Action>
            </>
          )}
          {allow && (
            <Action click={() => open(approval ? 'orgDecide' : 'decide', 'Approval decision', p)}>
              Review approval
            </Action>
          )}
        </>
      )}
    </div>
  )
}
export function OrgAction({ ctx, op, item: p }) {
  const {
    data: { org: o },
    office,
    actor,
    save,
  } = ctx
  const form = { busy: ctx.busy, cancel: ctx.close }
  const [selected, select] = useState([]),
    [checked, check] = useState({}),
    [counted, setCounted] = useState(o.counted)
  const employees = o.directory
    .filter((e) => e.issued && e.status === 'active')
    .map((e) => ({ ...e, name: e.name + ' · ' + e.login }))
  const d = p.d || p,
    u = p.u,
    others = activeTeams(o).filter((t) => t.id !== d.id)
  const submit = (fields) => save(op, { department: d.id, ...fields })
  switch (op) {
    case 'orgDetail':
      return <Department ctx={ctx} d={p} />
    case 'orgCase':
      return <Case ctx={ctx} p={p} />
    case 'orgStaff':
      return <Staff ctx={ctx} p={p} form={form} />
    case 'orgSetup':
      return (
        <Form
          {...form}
          label="Create structure"
          onSave={() =>
            save(op, {
              selection: Object.fromEntries(
                (selected.length ? [...new Set(['General Administration', ...selected])] : []).map((k) => [
                  k,
                  checked[k] || [],
                ]),
              ),
            })
          }
        >
          <p>
            Choose departments and optional subdepartments. General Administration is included with every
            selection. Select none to keep just General.
          </p>
          {Object.keys(templates).map((name) => {
            const forced =
              selected.some((n) => n !== 'General Administration') && name === 'General Administration'
            const included = selected.includes(name) || forced
            return (
              <div key={name}>
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={included}
                    disabled={forced}
                    onChange={(e) =>
                      select(e.target.checked ? [...selected, name] : selected.filter((x) => x !== name))
                    }
                  />
                  {name}
                </label>
                {included && (
                  <Checks
                    items={templates[name]}
                    values={checked[name] || []}
                    set={(v) => check({ ...checked, [name]: v })}
                  />
                )}
              </div>
            )
          })}
        </Form>
      )
    case 'orgDepartment':
      return (
        <Form
          {...form}
          label={p.id ? 'Save department' : 'Create department'}
          onSave={(f) => submit({ ...f, primary: !!f.primary })}
        >
          <Field label="Department name" name="name" maxLength="70" defaultValue={p.name} />
          <Options
            label="Head of department"
            items={employees}
            name="head"
            empty="No head · Society Super Admin covers"
            defaultValue={p.head || ''}
          />
          <Options label="Assignment method" name="method" items={methods} defaultValue={p.method} />
          {p.id !== o.defaultId ? (
            <label className="choice">
              <input type="checkbox" name="primary" />
              Make default for unmatched requests
            </label>
          ) : (
            <small>Default for unmatched requests. Change this in assignment settings.</small>
          )}
          <small>
            Automatic assignment uses availability, permissions, subdepartment and specialization. When
            nobody qualifies, the case stays in the queue.
          </small>
        </Form>
      )
    case 'orgUnit':
      return (
        <Form
          {...form}
          label="Save subdepartment"
          invalid={!leading(actor, d)}
          onSave={(f) => submit({ unit: u?.id, ...f })}
        >
          <small>{d.name}</small>
          {office && <Field name="name" label="Subdepartment name" defaultValue={u?.name} maxLength="70" />}
          {leading(actor, d) && (
            <Options
              label="Supervisor"
              items={employees.filter(
                (e) => office || e.id === u?.supervisor || (e.id !== d.head && e.id !== actor.id),
              )}
              name="supervisor"
              empty="No supervisor"
              defaultValue={u?.supervisor || ''}
            />
          )}
          {u?.supervisor && (
            <Action click={() => save('orgAbsence', { department: d.id, unit: u.id, away: !u.away })}>
              {u.away ? 'Confirm supervisor return' : 'Mark supervisor away'}
            </Action>
          )}
        </Form>
      )
    case 'orgPolicy':
      return (
        <Form {...form} onSave={(f) => save(op, { ...f, counted })}>
          <Options
            label="Default department"
            items={activeTeams(o)}
            name="defaultId"
            defaultValue={o.defaultId}
          />
          <h3>Count toward active workload</h3>
          <small>Count each task once across all departments. Ties are resolved randomly.</small>
          <Checks items={stages} values={counted} set={setCounted} />
        </Form>
      )
    case 'orgCover':
      return (
        <Form {...form} label="Appoint acting head" onSave={submit}>
          <b>
            {p.name} · {person(o, p.head)}
          </b>
          <Options
            items={employees.filter((e) => e.id !== p.head)}
            name="id"
            label="Acting head"
            empty="Select an employee"
            required
          />
          <Field name="start" type="date" label="Start date (PKT)" />
          <Field name="end" type="date" label="Planned last day (PKT)" />
          <p>
            The acting head inherits the head’s permissions and approval limit. Both can decide approvals.
            Cover continues until the head selects Return to duty.
          </p>
        </Form>
      )
    case 'orgRule':
    case 'orgSubmit':
      return <Intake ctx={ctx} p={p} op={op} form={form} />
    case 'orgRemove':
      return (
        <Form {...form} label="Retire rule" onSave={() => save('orgRule', { id: p.id, remove: true })}>
          <p>
            Retire {p.name} for new requests. Existing approvals and cases retain their current routing.
          </p>
        </Form>
      )
    case 'orgDecide':
      return (
        <Form
          {...form}
          label="Submit decision"
          onSave={(f) => save(op, { ...f, id: p.id, index: p.routing.index })}
        >
          <h3>{p.title}</h3>
          <small>
            {p.step} · {p.department}
          </small>
          <Options
            name="decision"
            label="Decision"
            items={['Approve', 'Reject'].filter((k) => p[k.toLowerCase()])}
            empty="Choose a decision"
            required
          />
          <Field name="note" label="Decision note" maxLength="260" />
        </Form>
      )
    case 'orgProgress':
      return (
        <Form {...form} onSave={(f) => save(op, { id: p.id, ...f })}>
          <b>{p.title}</b>
          <Options items={stages.slice(0, 3)} label="Status" name="stage" defaultValue={p.stage} />
        </Form>
      )
    case 'orgPrepare':
      return (
        <Form {...form} label="Redirect new work" onSave={submit}>
          <p>Stop incoming work for {d.name}. Resolve every open case before completing the archive.</p>
          {d.id === o.defaultId ? (
            <Options
              label="New default department"
              required
              name="replacement"
              empty="Choose a replacement"
              items={others}
            />
          ) : (
            <b>New work goes to {dept(o, o.defaultId).name}.</b>
          )}
        </Form>
      )
    case 'orgArchive': {
      const people = o.directory.filter((x) => o.staff[x.id].primary === d.id)
      return (
        <Form
          {...form}
          label="Archive department"
          onSave={(f) =>
            submit({
              units: Object.fromEntries(d.units.map((u) => [u.id, f[u.id]])),
              replacements: Object.fromEntries(people.map((p) => [p.id, f[p.id]])),
            })
          }
        >
          <p>
            Archive {d.name} and preserve its history. Additional assignments will be removed. Moved
            subdepartments keep their supervisors.
          </p>
          {people.length > 0 && <h3>Replacement primary departments</h3>}
          {people.map((p) => (
            <Options
              key={p.id}
              label={p.name}
              items={others}
              name={p.id}
              required
              empty="Choose department"
            />
          ))}
          {d.units.length > 0 && <h3>Move or archive each subdepartment</h3>}
          {d.units.map((u) => (
            <Options
              key={u.id}
              label={u.name}
              name={u.id}
              required
              empty="Choose action"
              items={[
                { id: 'archive', name: 'Archive' },
                ...others.map((x) => ({ ...x, name: 'Move to ' + x.name })),
              ]}
            />
          ))}
        </Form>
      )
    }
    case 'orgReturn':
    case 'orgCancelCover':
      return (
        <Form
          {...form}
          label={op === 'orgReturn' ? 'Return to duty' : 'Cancel appointment'}
          onSave={submit}
        >
          <p>
            {op === 'orgReturn'
              ? 'End acting access and take back pending approvals for ' + d.name + '?'
              : 'Cancel the scheduled appointment for ' + d.name + '?'}
          </p>
        </Form>
      )
  }
}

import { can, active } from '../access/policy.mjs'
import { deny, rows, number } from '../access/core.mjs'
import { one } from '../data.mjs'
import { check, line } from '../validation.mjs'
import { isApplication, codes } from '../catalog.mjs'
import { configure } from './config.mjs'
import { approval, eligible, getTeam, workPeople, currentTeams } from './model.mjs'
import { leading, stages } from './options.mjs'
import { handover, invalidate, sync } from './sync.mjs'

export function rights(ctx, w) {
  const { actor, people, roles, org: o } = ctx
  const d = getTeam(o, w.department_id)
  if (!d || w.resolved_at) return {}
  const a = approval(o, people, roles, d, w)
  const decide =
    actor.super || (a ? a.actors.includes(actor.id) : !w.escalated && w.assigned_to === actor.id)
  return {
    step: a?.step,
    actors: a?.actors || [],
    approve: w.approval && decide && can(actor, w.module + ':Approve'),
    reject: w.approval && decide && can(actor, w.module + ':Reject') && (actor.super || !a || a.canReject),
    claim:
      !actor.super &&
      !w.approval &&
      !w.assigned_to &&
      d.method === 'Self-assignment' &&
      eligible(o, d, w, actor, people, roles),
  }
}
export async function organizationView(ctx) {
  const { db, actor, org: o, slug, society, people } = ctx
  if (!o) return {}
  const id = actor.super ? 'super' : actor.id
  const browse =
    can(actor, '03:View') ||
    currentTeams(o).some((d) => leading(actor, d) || d.units.some((u) => u.supervisor === actor.id))
  const directory = workPeople(people)
    .filter((p) => browse || p.id === actor.id)
    .map(({ id, name, job, login, status, issued }) => ({
      id,
      name,
      job,
      login,
      status,
      issued,
    }))
  const staff = Object.fromEntries(
    directory.map((p) => {
      const a = o.staff[p.id]
      const show =
        actor.super ||
        actor.id === p.id ||
        currentTeams(o).some((d) => d.cover?.started && d.cover.id === actor.id && d.head === p.id)
      return [p.id, show ? a : { primary: a.primary, additional: a.additional, units: a.units }]
    }),
  )
  const notices = await rows(
    db,
    'SELECT id,message,created_at FROM department_notices WHERE society=$1 AND $2=ANY(recipients) AND NOT ($2=ANY(seen)) ORDER BY id DESC',
    slug,
    id,
  )
  const history = actor.super
    ? await rows(
        db,
        'SELECT actor,event,occurred_at FROM organization_history WHERE society=$1 ORDER BY id DESC LIMIT 100',
        slug,
      )
    : []
  const jobs = await rows(
    db,
    `SELECT w.id,w.membership_id,w.booking_id,w.case_id,w.request_id,w.module,w.title,w.department,w.department_id,w.unit_id,w.stage,w.routing,w.approval,w.assigned_to,w.escalated,w.submitted_at,w.resolved_at,w.resolution,p.full_name AS assignee,
 r.kind,address FROM work_items w LEFT JOIN access_people p ON w.assigned_to=p.id
 LEFT JOIN resident_records r ON w.request_id=r.id LEFT JOIN access_properties pr ON r.property=pr.id
 WHERE w.society=$1 ORDER BY w.id DESC`,
    slug,
  )
  const work = jobs
    .filter((w) => society.modules[w.module] === 'Enabled' && can(actor, w.module + ':View'))
    .map((w) => ({ ...w, ...rights(ctx, w) }))
  return {
    org: {
      ...o,
      browse,
      teams: browse
        ? o.teams
        : o.teams.map(({ id, name, state, units }) => ({
            id,
            name,
            state,
            units: units.map(({ id, name }) => ({ id, name })),
          })),
      staff,
      directory,
      notices,
      history,
      routes: o.routes.filter((r) => !r.disabled && (browse || can(actor, r.module + ':Create'))),
    },
    work: work.filter((w) => !w.resolved_at),
    closed: work.filter((w) => w.resolved_at),
  }
}
// Use the same evaluation in the confirmation form and when committing the step.
export function approvalCount({ org, people, roles, actor }, w) {
  const { steps, index } = w.routing
  if (steps[index] !== 'Supervisor' || steps[index + 1] !== 'HOD') return 1
  const d = getTeam(org, w.department_id)
  if (!d?.head || !d.units.some((u) => u.id === w.unit_id && u.supervisor === d.head && !u.away)) return 1
  const next = { ...w, routing: { ...w.routing, index: index + 1 } }
  return approval(org, people, roles, d, next).actors.includes(actor.id) ? 2 : 1
}
export async function decision(ctx, b, w) {
  const { db, actor } = ctx
  const r = w.routing
  const action = b.decision
  const perm = rights(ctx, w)
  check(w.approval && r.steps?.length && b.index === r.index, 'This approval has changed.', 409)
  deny(action === 'Approve' ? perm.approve : action === 'Reject' && perm.reject)
  const note = line(b.note, 'Decision note', 260)
  const count = action === 'Approve' ? approvalCount(ctx, w) : 1
  const steps = r.steps.slice(r.index, r.index + count)
  r.index += count
  r.decisions.push({ steps, action, note, actor: actor.login, at: new Date().toISOString() })
  const done = action === 'Reject' || r.index === r.steps.length
  await db.query('UPDATE work_items SET routing=$2 WHERE id=$1', [w.id, r])
  if (done)
    await db.query(
      'UPDATE work_items SET resolved_at=now(),resolution=$2,resolved_by=$3,resolved_staff=$4 WHERE id=$1',
      [w.id, action + ' · ' + note, actor.super ? actor.id : null, actor.super ? null : actor.id],
    )
  return done
}
export async function orgCommand(ctx, b) {
  const { db, slug, org: o, society, actor } = ctx
  deny(o && ctx.surface !== 'resident')
  if (b.op === 'orgRead') {
    await db.query(
      'UPDATE department_notices SET seen=array_append(seen,$2) WHERE society=$1 AND $2=ANY(recipients) AND NOT ($2=ANY(seen))',
      [slug, actor.super ? 'super' : actor.id],
    )
    return
  }
  if (b.op === 'orgSubmit') {
    const m = b.module
    deny(
      codes.includes(m) &&
        m !== '01' &&
        society.modules[m] === 'Enabled' &&
        can(actor, m + ':View') &&
        can(actor, m + ':Create'),
    )
    if (b.rule)
      check(
        o.routes.some((r) => r.module === m && r.id === b.rule && !r.disabled),
        'Select a category for this module.',
      )
    const { rules } = await one(db, 'SELECT rules FROM societies WHERE slug=$1', [slug])
    const snapshots = isApplication(m)
      ? { applications: rules.applications, charges: rules.charges }
      : m === '26'
        ? { complaints: rules.complaints }
        : {}
    const routing = {
      rule: b.rule || null,
      amount: number(b.amount ?? 0, 0, 999999999999),
      openedBy: actor.login,
    }
    return one(
      db,
      'INSERT INTO work_items(society,module,title,snapshots,routing) VALUES($1,$2,$3,$4,$5) RETURNING id',
      [slug, m, line(b.title, 'Case title', 150), snapshots, routing],
    )
  }
  if (!['orgClaim', 'orgDecide', 'orgProgress'].includes(b.op)) return configure(ctx, b)
  const w = await one(
    db,
    'SELECT * FROM work_items WHERE society=$1 AND id=$2 AND resolved_at IS NULL FOR UPDATE',
    [slug, number(b.id, 1, 2147483647)],
  )
  check(w, 'This case has already closed.', 409)
  deny(society.modules[w.module] === 'Enabled' && can(actor, w.module + ':View'))
  check(!w.membership_id || b.op === 'orgClaim', 'Review this application in Membership & ownership.', 409)
  check(!w.case_id, 'Use the original application to review this request.', 409)
  check(!w.booking_id || b.op === 'orgClaim', 'Review this application in Booking & allotment.', 409)
  if (b.op === 'orgClaim') {
    deny(rights(ctx, w).claim)
    await handover(db, w, actor.id)
    await db.query('UPDATE work_items SET assigned_to=$2 WHERE id=$1', [w.id, actor.id])
  } else if (b.op === 'orgProgress') {
    deny(!w.approval && can(actor, w.module + ':Edit') && stages.slice(0, 3).includes(b.stage))
    await db.query('UPDATE work_items SET stage=$2 WHERE id=$1', [w.id, b.stage])
    if (w.request_id)
      await db.query('UPDATE resident_records SET status=$2 WHERE id=$1', [
        w.request_id,
        b.stage === 'Open' ? 'Open' : 'In progress',
      ])
  } else await decision(ctx, b, w)
}
export async function refreshOrg(ctx, b) {
  const { db, org: o, society, people } = ctx
  if (['role', 'privileges'].includes(b.op) && o) {
    const affected = people.filter((p) => (b.op === 'role' ? p.roles.includes(b.id) : p.id === b.id))
    await invalidate(
      db,
      currentTeams(o)
        .filter((d) => d.cover?.started && affected.some((p) => p.id === d.head))
        .map((d) => d.cover.id),
    )
  }
  if (
    [
      'change',
      'email',
      'numbers',
      'reset',
      'issueOwner',
      'owner',
      'family',
      'property',
      'renter',
      'pay',
      'reviewPayment',
      'orgRead',
    ].includes(b.op)
  )
    return
  await sync(db, society, o, b.op.startsWith('org'))
}

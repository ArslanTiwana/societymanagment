import { randomUUID } from 'node:crypto'
import { codes } from '../catalog.mjs'
import { one } from '../data.mjs'
import { line, check } from '../validation.mjs'
import { dateOnly, deny, number } from '../access/core.mjs'
import { active, personnel } from '../access/policy.mjs'
import { availability, methods, levels, stages, includesDept, leading } from './options.mjs'
import {
  today,
  team,
  unit,
  currentTeams,
  openTeams,
  getTeam,
  setup,
  history,
  workPeople,
} from './model.mjs'
import { invalidate } from './sync.mjs'

function selection(ids, items) {
  check(Array.isArray(ids) && ids.every((k) => items.includes(k)), 'Invalid selection.')
  return [...new Set(ids)]
}
function unique(list, id, name) {
  const clean = line(name, 'Name', 70)
  check(
    !list.some((x) => x.id !== id && x.name.toLowerCase() === clean.toLowerCase()),
    'That name is already in use.',
  )
  return clean
}
function validPerson(ctx, id) {
  const p = ctx.find(id)
  check(active(p) && personnel.includes(p.kind), 'Select an employee with an active work account.')
  return p.id
}
function target(o, id) {
  const d = openTeams(o).find((d) => d.id === id)
  check(d, 'Choose an active department.')
  return d
}
function moveStaff(ctx, d, b) {
  const o = ctx.org
  const people = workPeople(ctx.people)
  const valid = openTeams(o)
  for (const u of d.units) {
    const to = b.units?.[u.id]
    if (to === 'archive') continue
    const next = target(o, to)
    unique(next.units, null, u.name)
    next.units.push({ ...u, away: false })
    u.movedTo = next.id
  }
  for (const p of people) {
    const a = o.staff[p.id]
    if (a.primary === d.id) a.primary = target(o, b.replacements?.[p.id]).id
    a.additional = a.additional.filter((id) => id !== d.id && id !== a.primary)
    a.units = a.units.filter((id) =>
      valid.some((x) => includesDept(a, x.id) && x.units.some((u) => u.id === id)),
    )
  }
  for (const r of o.routes.filter((r) => r.department === d.id)) {
    const dest = d.units.find((u) => u.id === r.unit)?.movedTo
    if (dest) r.department = dest
    else {
      r.department = o.defaultId
      r.unit = null
    }
  }
  d.state = 'Archived'
  d.archivedOn = today()
}
async function directory(ctx, b) {
  const o = ctx.org,
    actor = ctx.actor
  const d = getTeam(o, b.department)
  if (b.op === 'orgSetup') {
    deny(actor.super && !o.ready)
    setup(o, b.selection)
    await ctx.db.query(
      'UPDATE work_items SET department=$1 WHERE society=$2 AND department_id=$3 AND resolved_at IS NULL',
      [o.teams[0].name, ctx.slug, o.defaultId],
    )
    return 'Initial departments'
  }
  if (b.op === 'orgDepartment') {
    deny(actor.super)
    if (b.department) target(o, b.department)
    const name = unique(currentTeams(o), d?.id, b.name)
    check(methods.includes(b.method), 'Choose an assignment method.')
    const row = d || team(name)
    const head = b.head ? validPerson(ctx, b.head) : null
    check(!row.cover || head === row.head, 'End coverage before changing this head.')
    Object.assign(row, { name, head, method: b.method })
    if (!d) o.teams.push(row)
    if (b.primary) o.defaultId = row.id
    return (d ? 'Updated ' : 'Created ') + name
  }
  if (b.op === 'orgStaff') {
    deny(actor.super)
    check(workPeople(ctx.people).some((p) => p.id === b.id))
    const primary = target(o, b.primary).id
    const additional = selection(
      b.additional,
      openTeams(o).map((t) => t.id),
    ).filter((id) => id !== primary)
    const allowed = openTeams(o).filter((x) => [primary, ...additional].includes(x.id))
    const units = selection(
      b.units,
      allowed.flatMap((x) => x.units.map((u) => u.id)),
    )
    const skills = selection(
      b.skills,
      o.routes.filter((r) => allowed.some((x) => x.id === r.department) && !r.disabled).map((r) => r.id),
    )
    check(availability.includes(b.availability))
    o.staff[b.id] = {
      primary,
      additional,
      units,
      skills,
      availability: b.availability,
      limit: number(b.limit, 0, 999999999999),
    }
    return 'Staff assignment · ' + ctx.find(b.id).name
  }
  if (b.op === 'orgPolicy') {
    deny(actor.super)
    o.defaultId = target(o, b.defaultId).id
    o.counted = selection(b.counted, stages)
    check(o.counted.length, 'Select at least one workload status.')
    return 'Routing defaults'
  }
  if (b.op === 'orgRule') {
    const old = b.id ? o.routes.find((r) => r.id === b.id) : null
    if (b.id) check(old && !old.disabled, 'Rule unavailable.')
    if (old) deny(leading(actor, getTeam(o, old.department)))
    if (b.remove && old) {
      old.disabled = true
      for (const a of Object.values(o.staff)) a.skills = a.skills.filter((id) => id !== old.id)
      return 'Retired category · ' + old.name
    }
    target(o, b.department)
    deny(leading(actor, d))
    check(
      codes.includes(b.module) && ctx.society.modules[b.module] === 'Enabled' && b.module !== '01',
      'Choose an enabled module.',
    )
    const keyword = b.keyword ? line(b.keyword, 'Match text', 65) : ''
    check(
      !o.routes.some(
        (r) =>
          !r.disabled &&
          r.id !== b.id &&
          r.module === b.module &&
          r.keyword.toLowerCase() === keyword.toLowerCase(),
      ),
      'This module already has a rule for that text or default.',
    )
    if (b.unit)
      check(
        d.units.some((u) => u.id === b.unit),
        'Invalid subdepartment.',
      )
    const steps = selection(b.steps, levels).sort((x, y) => levels.indexOf(x) - levels.indexOf(y))
    const rule = {
      id: old?.id || randomUUID(),
      name: unique(
        o.routes.filter((r) => !r.disabled),
        old?.id,
        b.name,
      ),
      department: d.id,
      unit: b.unit || null,
      module: b.module,
      keyword,
      steps,
    }
    if (old) Object.assign(old, rule)
    else o.routes.push(rule)
    return 'Routing category · ' + rule.name
  }
  check(d && d.state !== 'Archived', 'Department unavailable.')
  const u = d.units.find((x) => x.id === b.unit)
  if (b.op === 'orgUnit') {
    if (b.unit) check(u)
    deny(actor.super || (u && leading(actor, d)))
    const row = u || unit('')
    if (actor.super) row.name = unique(d.units, u?.id, b.name)
    const supervisor = b.supervisor ? validPerson(ctx, b.supervisor) : null
    if (supervisor !== row.supervisor) {
      deny(actor.super || !supervisor || (supervisor !== d.head && supervisor !== actor.id))
      row.away = false
    }
    row.supervisor = supervisor
    if (!u) d.units.push(row)
    return 'Subdepartment · ' + row.name
  }
  if (b.op === 'orgAbsence') {
    check(u?.supervisor, 'Choose a supervisor first.')
    deny(leading(actor, d) || actor.id === u.supervisor)
    check(typeof b.away === 'boolean')
    u.away = b.away
    return (b.away ? 'Supervisor away · ' : 'Supervisor returned · ') + u.name
  }
  if (b.op === 'orgCover') {
    deny(actor.super)
    check(d.head && !d.cover && d.head !== b.id, 'Choose another officer for coverage.')
    const start = dateOnly(b.start),
      end = dateOnly(b.end)
    check(start <= end && end >= today(), 'Check the appointment dates.')
    d.cover = { start, end, id: validPerson(ctx, b.id) }
    return 'Appointed acting head · ' + d.name
  }
  if (b.op === 'orgReturn' || b.op === 'orgCancelCover') {
    check(d.cover, 'No appointment.')
    if (b.op === 'orgReturn') deny(d.head === actor.id && d.cover.started)
    else deny(actor.super && !d.cover.started)
    await invalidate(ctx.db, [d.cover.id])
    d.cover = null
    return (b.op === 'orgReturn' ? 'Returned to duty · ' : 'Cancelled appointment · ') + d.name
  }
  deny(actor.super)
  if (b.op === 'orgPrepare') {
    check(d.state === 'Active' && openTeams(o).length > 1, 'Keep at least one active department.')
    if (d.id === o.defaultId) {
      check(b.replacement !== d.id, 'Choose a new default department.')
      o.defaultId = target(o, b.replacement).id
    }
    d.state = 'Retiring'
    return 'Redirected new work · ' + d.name
  }
  if (b.op === 'orgResume') {
    check(d.state === 'Retiring')
    d.state = 'Active'
    return 'Resumed intake · ' + d.name
  }
  check(b.op === 'orgArchive' && d.state === 'Retiring', 'Prepare for archival first.')
  check(!d.cover && !d.units.some((u) => u.away), 'Finish temporary coverage first.', 409)
  check(
    !(await one(
      ctx.db,
      'SELECT 1 FROM work_items WHERE society=$1 AND department_id=$2 AND resolved_at IS NULL LIMIT 1',
      [ctx.slug, d.id],
    )),
    'Resolve all outstanding work first.',
    409,
  )
  moveStaff(ctx, d, b)
  return 'Archived · ' + d.name
}

export async function configure(ctx, b) {
  const o = ctx.org
  const before = structuredClone(o)
  const event = await directory(ctx, b)
  o.ready = true
  await history(ctx.db, ctx.slug, ctx.actor.login, event, { before, after: o })
}

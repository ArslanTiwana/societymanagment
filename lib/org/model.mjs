import { randomUUID, randomInt } from 'node:crypto'
import { check } from '../validation.mjs'
import { one } from '../data.mjs'
import { active, personnel, effective, can } from '../access/policy.mjs'
import { includesDept, templates, stages } from './options.mjs'

export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Karachi' }).format(new Date())
export const team = (name) => ({
  name,
  id: randomUUID(),
  state: 'Active',
  units: [],
  method: 'Manual',
  head: null,
})
export const unit = (name) => ({ name, id: randomUUID(), supervisor: null, away: false })
export const assignment = (primary) => ({
  primary,
  additional: [],
  units: [],
  skills: [],
  availability: 'Unknown',
  limit: 0,
})
export const openTeams = (o) => o.teams.filter((d) => d.state === 'Active')
export function setPrimary(o, personId, departmentId) {
  check(o, 'Set up departments first.', 409)
  const d = openTeams(o).find((t) => t.id === departmentId)
  check(d, 'Choose an active department.')
  const prev = o.staff[personId] || assignment(d.id)
  o.staff[personId] = {
    ...prev,
    primary: d.id,
    additional: (prev.additional || []).filter((id) => id !== d.id),
  }
  return d
}
export const currentTeams = (o) => o.teams.filter((d) => d.state !== 'Archived')
export const getTeam = (o, id) => o.teams.find((d) => d.id === id)
export const workPeople = (people) =>
  people.filter((p) => personnel.includes(p.kind) && p.status !== 'ended')
export function setup(o, selection) {
  check(
    selection && typeof selection === 'object' && !Array.isArray(selection),
    'Choose department templates.',
  )
  const list = Object.keys(selection)
  if (list.length) {
    const general = 'General Administration'
    const first = o.teams[0]
    first.name = general
    for (const name of new Set([general, ...list])) {
      const chosen = selection[name] ?? []
      check(
        Object.hasOwn(templates, name) &&
          Array.isArray(chosen) &&
          chosen.every((n) => templates[name].includes(n)),
        'Invalid template selection.',
      )
      const d = name === general ? first : team(name)
      if (d !== first) o.teams.push(d)
      d.units = [...new Set(chosen)].map(unit)
    }
  }
  o.ready = true
}
export function fresh() {
  const d = team('General')
  return { teams: [d], defaultId: d.id, ready: false, staff: {}, routes: [], counted: [...stages] }
}
export const enabledOrg = (s) => s.modules['03'] === 'Enabled'
export async function readOrg(db, slug) {
  return (await one(db, 'SELECT state FROM organizations WHERE society=$1', [slug]))?.state
}
export async function storeOrg(db, slug, o) {
  await db.query(
    'INSERT INTO organizations(society,state) VALUES($1,$2) ON CONFLICT(society) DO UPDATE SET state=excluded.state',
    [slug, o],
  )
}
export function powers(o, p, people, roles) {
  const rights = new Set(effective(p, roles))
  let delegatedAdmin = false
  for (const d of o ? currentTeams(o) : []) {
    if (!d.cover?.started || d.cover.id !== p.id) continue
    const h = people.find((a) => a.id === d.head)
    if (!active(h)) continue
    if (h.kind === 'administrator') delegatedAdmin = true
    for (const right of effective(h, roles)) rights.add(right)
  }
  return { permissions: [...rights], delegatedAdmin }
}
export function approval(o, people, roles, d, w) {
  const { steps = [], index = 0, amount = 0 } = w.routing
  if (!steps.length) return null
  const step = steps[index]
  const u = d.units.find((u) => u.id === w.unit_id)
  const shared = d.cover?.started
  let leader = step === 'HOD' || (step === 'Supervisor' && (!u?.supervisor || u.away))
  if (step === 'Supervisor' && u?.away && shared) leader = false
  const id = leader ? d.head : step === 'Supervisor' && !u?.away ? u?.supervisor : null
  const p = people.find((p) => p.id === id)
  // Qualification is based on the office being covered. An acting officer's
  // personal financial limit never raises the absent officer's authority.
  const rights = active(p) ? effective(p, roles) : []
  const valid =
    rights.includes(w.module + ':View') &&
    rights.includes(w.module + ':Approve') &&
    o.staff[id]?.limit >= amount
  const actors = valid ? [id] : []
  if (valid && leader && shared && people.some((a) => a.id === d.cover.id && active(a)))
    actors.unshift(d.cover.id)
  return {
    step,
    index,
    actors,
    escalated: !actors.length,
    assigned_to: actors[0] || null,
    holder: id,
    canReject: rights.includes(w.module + ':Reject'),
  }
}
export function eligible(o, d, w, p, people, roles) {
  const a = o.staff[p.id]
  if (!active(p) || !includesDept(a, d.id) || ['Approved leave', 'Off duty'].includes(a.availability))
    return false
  if (
    currentTeams(o).some(
      (x) => (x.cover?.started && x.head === p.id) || x.units.some((u) => u.away && u.supervisor === p.id),
    )
  )
    return false
  if (w.unit_id && !a.units.includes(w.unit_id)) return false
  if (a.skills.length && !a.skills.includes(w.routing.rule)) return false
  const r = powers(o, p, people, roles)
  return can(r, w.module + ':View') && can(r, w.module + ':Edit')
}
export function distribute(o, d, w, people, roles, jobs) {
  const choices = workPeople(people)
    .filter((p) => eligible(o, d, w, p, people, roles))
    .map((p) => p.id)
    .sort()
  if (!choices.length) return null
  if (d.method === 'Round-robin') {
    const next = choices.find((id) => id > d.last) || choices[0]
    d.last = next
    return next
  }
  const loads = new Map(choices.map((id) => [id, 0]))
  for (const job of jobs) {
    if (
      loads.has(job.assigned_to) &&
      !job.resolved_at &&
      o.counted.includes(job.approval ? 'Approval' : job.stage)
    )
      loads.set(job.assigned_to, loads.get(job.assigned_to) + 1)
  }
  const min = Math.min(...loads.values())
  const tied = choices.filter((id) => loads.get(id) === min)
  return tied[randomInt(tied.length)]
}
export function match(o, w) {
  const rules = o.routes.filter((r) => r.module === w.module && !r.disabled)
  const text = ((w.kind || '') + ' ' + w.title).toLowerCase()
  const r = w.routing.rule
    ? rules.find((r) => r.id === w.routing.rule)
    : rules
        .filter((r) => text.includes(r.keyword.toLowerCase()))
        .sort((a, b) => b.keyword.length - a.keyword.length)[0]
  const original = r && getTeam(o, r.department)
  const d = original?.state === 'Active' ? original : getTeam(o, o.defaultId)
  const u = original === d ? d.units.find((x) => x.id === r.unit) : null
  w.department = d.name
  w.department_id = d.id
  w.unit_id = u?.id || null
  w.routing = {
    ...w.routing,
    rule: r?.id || null,
    category: r?.name || 'General',
    unit: u?.name || null,
    steps:
      w.case_id && w.routing.override?.length
        ? w.routing.override
        : w.approval && !w.membership_id && !w.booking_id && !w.case_id
          ? []
          : r?.steps || [],
    index: 0,
    decisions: [],
  }
  return d
}
export async function notify(db, slug, ids, message) {
  const recipients = [...new Set(ids.filter(Boolean))]
  await db.query('INSERT INTO department_notices(society,recipients,message) VALUES($1,$2,$3)', [
    slug,
    recipients,
    message,
  ])
  const { deliver } = await import('../notify/deliver.mjs')
  await deliver(db, slug, {
    ids: recipients,
    title: 'Organization',
    body: message,
    href: '#departments',
    source: '03',
  })
}
export async function history(db, slug, actor, event, snapshot) {
  await db.query('INSERT INTO organization_history(society,actor,event,snapshot) VALUES($1,$2,$3,$4)', [
    slug,
    actor,
    event,
    snapshot,
  ])
}

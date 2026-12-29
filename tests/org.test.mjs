import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { signIn, one } from '../lib/data.mjs'
import { install } from '../lib/install.mjs'
import { mutate } from '../lib/societies.mjs'
import { command, inspect } from '../lib/access/service.mjs'
import { openSession, generate } from '../lib/access/core.mjs'
import { distribute, assignment, team, fresh, setup, today } from '../lib/org/model.mjs'
import { templates } from '../lib/org/options.mjs'

test('Selectable templates, specialization and global workload', () => {
  assert.equal(Object.keys(templates).length, 14)
  const small = fresh()
  setup(small, {})
  assert.deepEqual(
    small.teams.map((d) => d.name),
    ['General'],
  )
  const o = fresh()
  setup(o, { 'General Administration': ['Reception'], Maintenance: ['Repairs'] })
  assert.equal(o.teams.length, 2)
  const d = o.teams[1]
  const people = ['a', 'b'].map((id) => ({
    id,
    issued: true,
    status: 'active',
    kind: 'employee',
    roles: [],
    overrides: { '26:View': true, '26:Edit': true },
  }))
  const w = { module: '26', unit_id: d.units[0].id, routing: { rule: 'r' } }
  for (const { id } of people)
    o.staff[id] = { ...assignment(o.defaultId), additional: [d.id], units: [w.unit_id] }
  const choose = (jobs) => distribute(o, d, w, people, [], jobs)
  d.method = 'Round-robin'
  assert.deepEqual([choose([]), choose([]), choose([])], ['a', 'b', 'a'])
  d.method = 'Lowest workload'
  const jobs = [
    { assigned_to: 'a', stage: 'Open', department_id: o.defaultId },
    { assigned_to: 'b', stage: 'Waiting' },
    { assigned_to: 'b', stage: 'Waiting' },
  ]
  assert.equal(choose(jobs), 'a')
  o.counted = ['Open']
  assert.equal(choose(jobs), 'b')
  o.staff.b.availability = 'Approved leave'
  assert.equal(choose(jobs), 'a')
  o.staff.a.skills = ['other']
  assert.equal(choose(jobs), null)
  o.staff.b.availability = 'On duty'
  o.staff.b.units = []
  assert.equal(choose(jobs), null)
})

test('Tenant setup, real intake, claims, approval authority, leave, archives and upgrades', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const root = await signIn(db, credentials)
  function portal(slug = 'foechs', surface = 'office', token = root) {
    const get = () => inspect(db, slug, surface, token)
    const run = async (op, args = {}) =>
      command(db, slug, surface, token, { ...args, op, version: (await get()).version })
    return { get, run, token }
  }
  const office = portal(),
    { get, run } = office
  const before = await get()
  const { teams, directory } = before.org
  assert.equal(teams.length, 8)
  assert.equal(before.work.length, 20)
  assert(before.work.every((w) => w.department_id))
  const [general, registry, engineering, maintenance, security, service, water] = teams
  const sara = directory.find((p) => p.login === 'EMP-001'),
    bilal = directory.find((p) => p.login === 'EMP-002'),
    guard = directory.find((p) => p.login === 'EMP-003')
  const ownerId = before.members.find((x) => x.login === '1025').id
  const ownerLogin = await run('reset', { id: ownerId, identity: true })
  const owner = portal(
    'foechs',
    'resident',
    await openSession(db, 'foechs', 'resident', {
      username: ownerLogin.login,
      password: ownerLogin.secret,
    }),
  )
  const household = await owner.get()
  assert(!household.org)
  assert(household.categories.every((r) => !r.department && !r.steps))
  await assert.rejects(() => owner.run('orgRead'))
  const property = household.properties[0].id,
    category = household.categories.find((r) => r.name === 'Water pressure').id
  const record = { property, category, title: 'Tanker not arriving', kind: 'Complaint' }
  await assert.rejects(() => owner.run('record', { ...record, category: 'invalid' }))
  await owner.run('record', record)
  const linked = (await get()).work.find((w) => w.title === record.title)
  assert.equal(linked.department_id, water.id)
  await run('orgProgress', { id: linked.id, stage: 'In progress' })
  assert.equal((await owner.get()).records.find((r) => r.id === linked.request_id).status, 'In progress')
  await run('decide', { id: linked.id, note: 'Dispatched' })
  assert.equal((await owner.get()).records.find((r) => r.id === linked.request_id).status, 'Closed')
  const staff = async (creds) =>
    portal(
      'foechs',
      'staff',
      await openSession(db, 'foechs', 'staff', { username: creds.login, password: creds.secret }),
    )
  const b = await run('reset', { id: bilal.id })
  const s = await run('reset', { id: sara.id })
  const head = await staff(s),
    worker = await staff(b)
  await assert.rejects(() => worker.run('orgDepartment', { name: 'Invalid', method: 'Manual' }))
  await assert.rejects(() =>
    head.run('orgUnit', { department: engineering.id, unit: engineering.units[0].id, supervisor: sara.id }),
  )
  await assert.rejects(() =>
    head.run('orgRule', { name: 'Redirect', module: '26', department: water.id, steps: [] }),
  )
  const open = async (module, title, amount = 0) => (await run('orgSubmit', { module, title, amount })).id
  const job = async (id) => (await get()).work.find((w) => w.id === id)
  const ticket = await open('26', 'Missed pickup')
  assert.equal((await job(ticket)).department_id, service.id)
  await assert.rejects(() => worker.run('orgClaim', { id: ticket }))
  await head.run('orgClaim', { id: ticket })
  await assert.rejects(() => head.run('orgClaim', { id: ticket }))
  assert.equal((await job(ticket)).assigned_to, sara.id)
  assert.equal((await job(await open('26', 'Water delivery'))).assigned_to, bilal.id)
  await run('orgStaff', { id: bilal.id, ...before.org.staff[bilal.id], availability: 'Off duty' })
  assert.equal((await job(await open('26', 'Water supply outage'))).assigned_to, null)
  assert((await get()).org.notices.some((n) => n.message.includes('Water Supply')))
  await run('orgRead')
  assert.equal((await get()).org.notices.length, 0)
  await run('orgStaff', { id: bilal.id, ...before.org.staff[bilal.id] })
  const u = engineering.units[0]
  await run('orgUnit', { department: engineering.id, unit: u.id, name: u.name, supervisor: sara.id })
  const own = await open('09', 'Technical review for a plot', 50000)
  const decided = { id: own, decision: 'Approve', index: 0, note: 'Verified' }
  await assert.rejects(() => run('decide', decided))
  await assert.rejects(() => worker.run('orgDecide', decided))
  await head.run('orgDecide', decided)
  assert.deepEqual((await get()).closed.find((w) => w.id === own).routing.decisions[0].steps, [
    'Supervisor',
    'HOD',
  ])
  const high = await open('09', 'Technical review with variation', 50001)
  assert.equal((await job(high)).escalated, true)
  await run('orgUnit', { department: engineering.id, unit: u.id, name: u.name, supervisor: bilal.id })
  const pending = await open('09', 'Technical review pending', 23000)
  assert.equal((await job(pending)).escalated, true)
  await head.run('orgAbsence', { department: engineering.id, unit: u.id, away: true })
  assert.equal((await job(pending)).assigned_to, sara.id)
  await run('orgCover', { department: engineering.id, id: bilal.id, start: today(), end: today() })
  await assert.rejects(() => worker.get())
  assert.equal((await job(pending)).escalated, true)
  await head.run('orgAbsence', { department: engineering.id, unit: u.id, away: false })
  await run('orgUnit', { department: engineering.id, unit: u.id, name: u.name, supervisor: '' })
  const acting = await staff(b)
  assert((await acting.get()).actor.permissions.includes('09:Approve'))
  assert.equal((await job(pending)).assigned_to, bilal.id)
  assert.equal((await job(high)).escalated, true)
  const late = await open('09', 'Technical review at the site')
  assert.equal((await job(late)).assigned_to, bilal.id)
  const version = (await get()).version
  const competing = await Promise.allSettled(
    [head, acting].map((a) =>
      command(db, 'foechs', 'staff', a.token, { op: 'orgDecide', ...decided, id: pending, version }),
    ),
  )
  assert.equal(competing.filter((x) => x.status === 'fulfilled').length, 1)
  assert.equal((await job(pending)).step, 'HOD')
  await assert.rejects(() => acting.run('orgDecide', { ...decided, id: pending }))
  await acting.run('orgDecide', { ...decided, id: pending, index: 1 })
  assert(!(await job(pending)))
  await db.query(
    "UPDATE organizations SET state=jsonb_set(state,'{teams,2,cover,end}','\"2020-01-01\"') WHERE society='foechs'",
  )
  for (const who of [office, acting, head]) {
    for (let i = 0; i < 2; i++)
      assert.equal((await who.get()).org.notices.filter((x) => x.message.includes('extended')).length, 1)
  }
  await assert.rejects(() => office.run('orgReturn', { department: engineering.id }))
  const role = before.roles.find((r) => r.name === 'Office approvals')
  await run('role', { ...role, permissions: role.permissions.filter((x) => x !== '09:Approve') })
  await assert.rejects(() => acting.get())
  assert.equal((await job(late)).escalated, true)
  await run('role', role)
  const again = await staff(s)
  await again.run('orgReturn', { department: engineering.id })
  assert.equal((await job(late)).assigned_to, sara.id)
  assert(!(await (await staff(b)).get()).actor.permissions.includes('09:Approve'))
  const asset = before.work.find((w) => w.module === '15')
  await run('orgPrepare', { department: security.id })
  const redirect = await open('15', 'Vehicle record')
  assert.equal((await job(redirect)).department_id, general.id)
  const archive = {
    department: security.id,
    units: { [security.units[0].id]: general.id, [security.units[1].id]: 'archive' },
  }
  await assert.rejects(() => run('orgArchive', archive), /outstanding/)
  await run('decide', { id: asset.id, note: 'Closed' })
  await assert.rejects(() => run('orgArchive', archive), /active department/)
  await run('orgArchive', { ...archive, replacements: { [guard.id]: general.id } })
  assert.equal((await get()).org.staff[guard.id].primary, general.id)
  await install(db)
  assert.equal((await get()).org.teams.find((d) => d.id === security.id).state, 'Archived')
  assert.equal((await get()).org.teams[0].units.length, 3)
  const pass = generate()
  await mutate(db, root, 'societies', {
    slug: 'other',
    profile: { name: 'Other', city: 'Islamabad', address: 'Office' },
    username: 'Chief',
    password: pass,
  })
  const token = await signIn(db, { society: 'other', username: 'Chief', password: pass })
  const other = portal('other', 'office', token)
  await assert.rejects(() => portal('foechs', 'office', token).get())
  await other.run('orgSetup', { selection: { Maintenance: ['Plumbing'] } })
  assert.deepEqual(
    (await other.get()).org.teams.map((d) => d.name),
    ['General Administration', 'Maintenance'],
  )
  await assert.rejects(() => other.run('orgPolicy', { defaultId: general.id, counted: ['Open'] }))
  await assert.rejects(() =>
    other.run('orgDepartment', { name: 'Foreign head', method: 'Manual', head: sara.id }),
  )
  await assert.rejects(() => other.run('orgSetup', { selection: {} }))
  const revision = (await one(db, "SELECT revision FROM societies WHERE slug='foechs'")).revision
  await assert.rejects(
    () => mutate(db, root, 'societies/foechs/modules', { revision, code: '03', state: 'Disabled' }),
    /pending/,
  )
})

import test from 'node:test'
import { membership } from '../lib/membership/service.mjs'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { signIn, transaction, one } from '../lib/data.mjs'
import { install } from '../lib/install.mjs'
import { mutate } from '../lib/societies.mjs'
import { inspect, command } from '../lib/access/service.mjs'
import { generate, openSession, context } from '../lib/access/core.mjs'
import { requestEmail, recovery } from '../lib/access/recovery.mjs'
import { effective } from '../lib/access/policy.mjs'

test('Account lifecycle and property isolation', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const slug = 'foechs',
    root = await signIn(db, credentials)
  const use = (surface, token) => {
    const get = () => inspect(db, slug, surface, token)
    const run = async (op, args = {}) =>
      command(db, slug, surface, token, { op, ...args, version: (await get()).version })
    return { get, run, token }
  }
  const office = use('office', root)
  // This legacy fixture exercises title transitions in a society without the formal transfer module.
  await db.prisma.societies.update({
    where: { slug },
    data: { modules: { ...(await office.get()).society.modules, 10: 'Disabled' } },
  })
  const start = await office.get()
  assert.equal(start.members.length, 14)
  assert.equal(start.employees.length, 3)
  const ownerId = (login) => start.members.find((p) => p.login === login).id
  const home = start.properties.find((p) => p.address.endsWith('House 86')),
    plot = start.properties.find((p) => p.address.endsWith('Plot 127'))
  const login = async ({ login, secret }, surface = 'resident') =>
    use(surface, await openSession(db, slug, surface, { username: login, password: secret }))
  const reset = (id) => office.run('reset', { id, identity: true })
  const first = await login(await reset(ownerId('1025')))
  const second = await login(await reset(ownerId('2040')))
  const familyCred = await reset(ownerId('1025-01'))
  const family = await login(familyCred),
    another = await login(familyCred)
  const renterCred = await reset(ownerId('1025-R01'))
  const renter = await login(renterCred)
  assert.equal((await first.get()).properties.length, 2)
  assert.equal((await second.get()).properties.length, 1)
  assert.equal((await family.get()).properties.length, 2)
  assert.equal((await renter.get()).records.filter((r) => r.kind === 'Bill').length, 1)
  assert.equal((await renter.get()).records.find((r) => r.kind === 'Bill').pay, true)
  assert(!(await renter.get()).records.some((r) => r.title.includes('Upper floor')))
  await assert.rejects(() => renter.run('family', { ids: [home.id], name: 'Test' }))
  await assert.rejects(() => second.run('family', { ids: [home.id], name: 'Test' }))
  await assert.rejects(() => first.run('renter', { property: home.id, name: 'Test', starts: '2026-01-01' }))
  await assert.rejects(() =>
    first.run('transfer', { property: home.id, mode: 'primary', holder: ownerId('2040') }),
  )
  await mutate(db, root, 'societies', {
    slug: 'east',
    profile: { name: 'East', city: 'City', address: 'Office' },
    username: 'EastOffice',
    password: generate(),
  })
  await assert.rejects(() => inspect(db, 'east', 'resident', first.token))
  await office.run('transfer', { property: home.id, mode: 'primary', holder: ownerId('2040') })
  assert.equal((await family.get()).properties.length, 1)
  const newLogin = (await renter.get()).actor.login
  assert.match(newLogin, /^2040-R/)
  await login({ ...renterCred, login: newLogin })
  await assert.rejects(() => login(renterCred))
  await second.run('confirm', { property: home.id, id: ownerId('1025-01') })
  assert.equal((await family.get()).properties.length, 2)
  const changed = await first.run('reset', { id: ownerId('1025-01') })
  await assert.rejects(() => family.get())
  await assert.rejects(() => another.get())
  const linked = await login(changed)
  const vehicle = (await linked.get()).records.find((r) => r.kind === 'Vehicle')
  await second.run('assign', { id: ownerId('1025-01'), ids: [], keep: [vehicle.id] })
  assert.equal((await linked.get()).properties.length, 1)
  assert.equal((await second.get()).records.find((r) => r.id === vehicle.id).retained, true)
  assert.equal((await second.get()).records.find((r) => r.kind === 'Domestic staff').status, 'Revoked')
  await office.run('death', { id: ownerId('2040') })
  await assert.rejects(() => second.get())
  assert.equal((await renter.get()).actor.login, newLogin)
  await office.run('departed', { id: ownerId('1025-R01'), property: home.id })
  await assert.rejects(() =>
    renter.run('record', { property: home.id, kind: 'Invitation', title: 'New guest' }),
  )
  const holder = ownerId('1025')
  await office.run('transfer', {
    mode: 'inheritance',
    property: home.id,
    holder,
    shares: [{ id: holder, share: 10000 }],
  })
  assert((await first.get()).links.some((l) => l.state === 'vacated'))
  await first.run('terminate', { property: home.id, id: ownerId('1025-R01') })
  await assert.rejects(() => renter.get())
  await assert.rejects(() => first.run('terminate', { property: home.id, id: ownerId('1025-R01') }))
  const after = await first.get()
  const bill = await one(db, "SELECT * FROM resident_records WHERE person=$1 AND kind='Bill'", [
    ownerId('1025-R01'),
  ])
  assert.equal(bill.payer, holder)
  assert.equal(bill.charge - bill.paid, 4000)
  assert.equal(after.records.find((r) => r.kind === 'Booking').refund_due, 4000)
  assert.equal(after.records.find((r) => r.kind === 'Complaint').status, 'Closed on departure')
  const ownerBill = after.records.find((r) => r.title === 'Development charges')
  const upper = after.records.find((r) => r.title === 'Maintenance · Upper floor')
  const activeRenter = await login(await reset(ownerId('1025-R02')))
  await assert.rejects(() =>
    activeRenter.run('pay', { amount: 1, id: ownerBill.id, reference: 'Not assigned' }),
  )
  await activeRenter.run('pay', { amount: 1200, id: upper.id, reference: 'P-421' })
  const claim = (await office.get()).payments.find((p) => p.reference === 'P-421')
  assert.equal((await activeRenter.get()).records.find((r) => r.id === upper.id).paid, 0)
  await assert.rejects(() => first.run('reviewPayment', { decision: 'Approve', id: claim.id }))
  await office.run('reviewPayment', { decision: 'Approve', id: claim.id })
  await assert.rejects(() => office.run('reviewPayment', { decision: 'Approve', id: claim.id }))
  assert.equal((await activeRenter.get()).records.find((r) => r.id === upper.id).paid, 1200)
  await first.run('record', { property: home.id, kind: 'Complaint', title: 'Fix streetlight' })
  const request = (await office.get()).requests.find((r) => r.title === 'Fix streetlight')
  await office.run('closeRequest', { id: request.id })
  assert(!(await office.get()).requests.some((r) => r.id === request.id))
  const future = await first.run('renter', {
    property: plot.id,
    starts: '2099-01-01',
    name: 'Scheduled resident',
    agreement: Buffer.from('%PDF-1.4').toString('base64'),
  })
  const tenant = await login(future)
  const attached = (await tenant.get()).links[0]
  assert.equal((await inspect(db, slug, 'resident', tenant.token, attached.id)).toString(), '%PDF-1.4')
  await assert.rejects(() => inspect(db, slug, 'resident', linked.token, attached.id))
  const buyer = ownerId('2051')
  await office.run('transfer', {
    mode: 'sale',
    property: plot.id,
    holder: buyer,
    shares: [{ id: buyer, share: 10000 }],
  })
  await assert.rejects(() => linked.get())
  assert.match((await tenant.get()).actor.login, /^2051-R/)
  const emailLinks = []
  const send = async (to, url, purpose) => emailLinks.push({ to, token: url.split('/').at(-1), purpose })
  const change = (email) =>
    transaction(db, async (c) =>
      requestEmail(await context(c, slug, 'resident', first.token, true), { email }, send),
    )
  await change('owner@example.org')
  const verify = () => recovery(db, slug, emailLinks.at(-1), send)
  await verify()
  await assert.rejects(verify)
  await change('second@example.org')
  assert.equal(emailLinks.at(-1).to, 'owner@example.org')
  assert.equal((await verify()).verify, true)
  await verify()
  assert.equal((await first.get()).actor.email, 'second@example.org')
  await recovery(db, slug, { op: 'forgot', login: '1025' }, send)
  const password = generate()
  await recovery(db, slug, { ...emailLinks.at(-1), password }, send)
  await assert.rejects(() => first.get())
  await login({ login: '1025', secret: password })
  const emp = start.employees.find((p) => p.login === 'EMP-002')
  const employeeCred = await reset(emp.id)
  const worker = await login(employeeCred, 'staff')
  const workerData = await worker.get()
  assert.equal(workerData.members.length, 0)
  assert(workerData.work.every((r) => ['26', '27'].includes(r.module)))
  await assert.rejects(() => worker.run('role', { name: 'Private', permissions: ['Manage staff'] }))
  await assert.rejects(() => worker.run('owner', { name: 'A' }))
  const reviewer = start.employees.find((p) => p.login === 'EMP-001')
  const manager = await login(await reset(reviewer.id), 'staff')
  assert.equal((await manager.get()).review, false)
  await assert.rejects(() => manager.run('reset', { id: reviewer.id }))
  const task = workerData.work.find((r) => r.module === '26')
  await office.run('assignTask', { id: task.id, assignee: emp.id })
  await office.run('privileges', {
    id: emp.id,
    roles: emp.roles,
    overrides: { '26:Edit': false, '26:Export': true },
  })
  await assert.rejects(() => worker.get())
  const newWorker = await login(employeeCred, 'staff')
  await assert.rejects(() => newWorker.run('decide', { id: task.id, note: 'No' }))
  const approval = start.work.find((r) => r.module === '09')
  await office.run('assignTask', { id: approval.id, assignee: reviewer.id, approval: true })
  for (const p of [emp, reviewer])
    await office.run('leave', { id: p.id, date: '2020-01-01', reason: 'Retirement' })
  await assert.rejects(() => newWorker.get())
  const left = await office.get()
  assert.equal(left.work.find((r) => r.id === task.id).assigned_to, null)
  assert.equal(left.work.find((r) => r.id === approval.id).escalated, true)
  await install(db, undefined)
  assert.equal((await office.get()).properties.length, 21)
  assert.equal((await office.get()).members.length, 15)
  await office.run('numbers', { prefix: 'MEM-', digits: 5, next_number: 18, step: 2 })
  await assert.rejects(
    () => office.run('owner', { name: 'Unapproved owner' }),
    (e) => e.status === 409,
  )
  const join = async (input) =>
    membership(db, slug, 'office', root, {}, { ...input, version: (await office.get()).version })
  for (const [name, identity, login] of [
    ['New Owner', 'DEMO101', null],
    ['Another Owner', 'DEMO102', 'MEM-00020'],
  ]) {
    const { id } = await join({ op: 'apply', name, type: 'Individual', idType: 'Passport', identity })
    await join({ op: 'approve', id, login })
  }
  const update = await office.get()
  assert.equal(update.settings.suggested, 'MEM-00022')
  const fresh = update.members.find((p) => p.login === 'MEM-00018')
  assert(!fresh.issued)
  await assert.rejects(() => office.run('issueOwner', { id: fresh.id, password: generate() }))
  await office.run('property', {
    address: 'New Street',
    holder: fresh.id,
    shares: [{ id: fresh.id, share: 10000 }],
  })
  const initial = generate()
  await office.run('issueOwner', { id: fresh.id, password: initial })
  const newOwner = await login({ login: fresh.login, secret: initial })
  const familyDetails = await newOwner.run('family', {
    ids: [(await newOwner.get()).properties[0].id],
    name: 'Household member',
  })
  const newRelative = await login(familyDetails)
  const account = (await newRelative.get()).actor
  await office.run('suspend', { id: account.id })
  await assert.rejects(() => newRelative.get())
  await assert.rejects(() => login(familyDetails))
  await office.run('restore', { id: account.id })
  await login(familyDetails)
  const officePassword = generate()
  const current = await one(db, "SELECT revision FROM societies WHERE slug='foechs'")
  await mutate(db, root, 'societies/foechs/administrator', {
    revision: current.revision,
    operation: 'reset',
    password: officePassword,
  })
  const original = use(
    'office',
    await signIn(db, { society: slug, username: 'OfficeAdmin', password: officePassword }),
  )
  const guard = start.employees.find((e) => !e.issued)
  const guardCred = await original.run('workLogin', {
    id: guard.id,
    roles: emp.roles,
    overrides: {},
    kind: 'employee',
  })
  const guardSession = await login(guardCred, 'staff')
  const shared = start.roles.find((r) => emp.roles.includes(r.id))
  await original.run('role', { ...shared, permissions: ['26:View'] })
  await assert.rejects(() => guardSession.get())
  await original.run('suspend', { id: guard.id })
  await original.run('restore', { id: guard.id })
  await original.run('reset', { id: guard.id })
  assert.deepEqual(
    (await original.get()).log.map((l) => l.event),
    ['Suspended', 'Permissions changed', 'Created'],
  )
  assert.deepEqual(Object.keys((await original.get()).log[0]).sort(), ['actor', 'at', 'event', 'login'])
  const hr = (await original.get()).work.find((w) => w.module === '32')
  await original.run('orgDecide', { id: hr.id, index: 0, decision: 'Approve', note: 'Reviewed' })
  const ver = await one(db, "SELECT revision FROM societies WHERE slug='foechs'")
  await mutate(db, root, 'societies/foechs/modules', {
    revision: ver.revision,
    code: '32',
    state: 'Disabled',
  })
  assert.equal((await original.get()).employees.length, 3)
  await mutate(db, root, 'societies/foechs/modules', {
    revision: ver.revision + 1,
    code: '02',
    state: 'Paused',
  })
  await assert.rejects(() => newOwner.get())
  assert.equal((await original.get()).employees.length, 3)
  await assert.rejects(() => original.run('owner', { name: 'Blocked' }))
})
test('Individual denials take precedence over all role grants', () => {
  const roles = [
    { id: 'a', permissions: ['02:View', '02:Create'] },
    { id: 'b', permissions: ['02:View', '02:Edit'] },
  ]
  assert.deepEqual(
    effective({ roles: ['a', 'b'], overrides: { '02:View': false, '02:Export': true } }, roles),
    ['02:Create', '02:Edit', '02:Export'],
  )
})

import { inspect, command } from '../lib/access/service.mjs'
import { openSession } from '../lib/access/core.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { signIn } from '../lib/data.mjs'
import { cases } from '../lib/cases/service.mjs'
const invalid = (p) => assert.rejects(p, (e) => [403, 409, 422, 404].includes(e.status))
test('Community workflows', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const root = await signIn(db, credentials)
  const client = (code, surface = 'office', token = root) => {
    const get = (b) => cases(db, 'foechs', surface, token, code, {}, b)
    const send = async (op, body = {}) => get({ version: (await get()).version, op, ...body })
    return { get, send }
  }
  const property = (await client('12').get()).properties[0].id
  await t.test('12 · plan, stop work, reinspection and completion', async () => {
    const { get, send } = client('12')
    const plan = { property, kind: 'New build', floors: 2, area: 3200, architect: 'Sample architect' }
    await invalid(send('apply', plan))
    plan.documents = [{ label: 'Building plan', name: 'plan.pdf', data: 'JVBERi0=' }]
    const { id } = await send('apply', plan)
    await invalid(send('apply', plan))
    await send('approve', { id })
    await send('stop', { id, note: 'Check boundary' })
    await invalid(send('complete', { id, note: 'Too soon' }))
    await send('pass', { id, note: 'Boundary corrected' })
    await send('complete', { id, note: 'Passed' })
    assert.equal((await get()).items.find((i) => i.id === id).status, 'Completed')
    await invalid(send('pass', { id, note: 'Late' }))
  })
  await t.test('13 · current owner and family verification, stale occupants blocked', async () => {
    const { get, send } = client('13')
    const { rows, version } = await get()
    const family = rows.find((r) => r.role === 'family')
    assert(rows.some((r) => r.role === 'owner' && r.address === family.address))
    await invalid(send('verify', { id: family.id, person: property }))
    await send('verify', { id: family.id, person: family.person })
    assert.equal((await get()).rows.find((r) => r.id === family.id).verified, (await get()).day)
    await invalid(get({ op: 'verify', id: family.id, person: family.person, version }))
  })
  await t.test('14 · separate rental portions, renewal, invalid or shortened term', async () => {
    const { get, send } = client('14')
    const { rows, day } = await get()
    const lower = rows.find((r) => r.portion === 'Ground floor')
    assert(rows.some((r) => r.portion === 'Upper floor' && r.property === lower.property))
    const id = lower.id
    await invalid(send('renew', { id, ends: day }))
    await send('renew', { id, ends: '2098-04-30' })
    await invalid(send('renew', { id, ends: '2098-04-29' }))
    assert.equal((await get()).rows.find((r) => r.id === id).ends, '2098-04-30')
  })
  await t.test('15 · plate and parking collisions, approval, revocation and reuse', async () => {
    const { get, send } = client('15')
    const vehicle = { property, plate: 'ICT-142', vehicle: 'Test car', colour: 'Blue', bay: 'G-1' }
    const { id } = await send('apply', vehicle)
    await invalid(send('apply', { ...vehicle, plate: 'ict 142', bay: '' }))
    await invalid(send('apply', { ...vehicle, plate: 'ABC-400' }))
    await send('approve', { id })
    await invalid(send('approve', { id }))
    await send('revoke', { id, note: 'Sold' })
    assert.equal((await get()).items.find((i) => i.id === id).status, 'Revoked')
    const next = await send('apply', vehicle)
    await send('reject', { id: next.id, note: 'Incomplete' })
  })
  await t.test('16 · expiry, worker ID, police evidence and approval', async () => {
    const { get, send } = client('16')
    await db.query(
      "UPDATE societies SET features=jsonb_set(features,'{16,police}','true') WHERE slug='foechs'",
    )
    const worker = {
      property,
      name: 'Sample worker',
      role: 'Gardener',
      badge: 'WD012',
      ends: '2099-01-01',
      shift: 'Morning',
    }
    await invalid(send('apply', { ...worker, ends: '2000-01-01' }))
    const { id } = await send('apply', worker)
    await invalid(send('apply', worker))
    await invalid(send('approve', { id, verified: true }))
    await send('attach', {
      id,
      documents: [{ label: 'Police verification', name: 'sample.pdf', data: 'JVBERi0=' }],
    })
    await invalid(send('approve', { id }))
    await send('approve', { id, verified: true })
    assert.equal((await get()).items.find((i) => i.id === id).status, 'Active')
    await send('revoke', { id, note: 'Contract ended' })
  })
  await t.test('17 · invitation dates, duplicate check-in, single and recurring exit', async () => {
    const { get, send } = client('17')
    const { day } = await get()
    const visit = { name: 'Demo guest', purpose: 'Visit', property, starts: day, ends: day }
    await invalid(send('apply', { ...visit, starts: '2000-01-01' }))
    for (const recurring of ['', 'on']) {
      const { id } = await send('apply', { ...visit, recurring })
      const pass = { id, gate: 'North gate' }
      await invalid(send('enter', pass))
      await send('approve', pass)
      await send('enter', pass)
      await invalid(send('enter', pass))
      await send('exit', pass)
      await invalid(send('exit', pass))
      if (recurring) await send('enter', pass)
      else await invalid(send('enter', pass))
    }
  })
  await t.test('18 · triage, response log and resolution', async () => {
    const { get, send } = client('18')
    const { id } = await send('apply', {
      property,
      priority: 'Urgent',
      category: 'Damage',
      location: 'Entrance',
      description: 'Damaged barrier',
    })
    await invalid(send('resolve', { id, note: 'Premature' }))
    await invalid(send('approve', { id }))
    await send('respond', { id, responder: 'Gate team', note: 'Sent' })
    await send('progress', { id, note: 'Area closed' })
    await send('resolve', { id, note: 'Repaired' })
    const report = (await get()).items.find((i) => i.id === id)
    assert.equal(report.status, 'Resolved')
    assert.equal(report.history.length, 4)
    await invalid(send('progress', { id, note: 'Late' }))
  })
  await t.test('19 · invalid numbers, confirmed publication, editing and removal', async () => {
    const { get, send } = client('19')
    const entry = { name: 'Test office', category: 'Office', hours: 'Day', phone: '000-000' }
    await invalid(send('save', { ...entry, phone: 'bad' }))
    await send('save', entry)
    const { id, published } = (await get()).rows[0]
    assert(!published)
    await invalid(send('publish', { id }))
    await send('publish', { id, confirmed: true })
    await invalid(send('remove', { id }))
    await send('save', { ...entry, id, hours: 'Evening' })
    assert.equal((await get()).rows[0].published, false)
    await send('remove', { id })
    assert.equal((await get()).rows.length, 0)
  })
  await t.test('Resident privacy, module switches, features and departure revocation', async () => {
    const office = () => inspect(db, 'foechs', 'office', root)
    const login = async (username) => {
      const state = await office()
      const id = state.members.find((p) => p.login === username).id
      const { secret } = await command(db, 'foechs', 'office', root, {
        op: 'reset',
        id,
        identity: true,
        version: state.version,
      })
      return openSession(db, 'foechs', 'resident', { username, password: secret })
    }
    const token = await login('1025-R01'),
      owner = await login('1025')
    const renter = (c) => client(c, 'resident', token)
    const { rows } = await renter('14').get()
    assert.equal(rows.length, 1)
    await invalid(renter('12').get())
    await invalid(renter('14').send('renew', { id: rows[0].id, ends: '2099-12-31' }))
    const contacts = client('19')
    await contacts.send('save', { name: 'Fixture', category: 'Test', phone: '0000', hours: 'Day' })
    assert.equal((await renter('19').get()).rows.length, 0)
    const first = (await contacts.get()).rows[0]
    await contacts.send('publish', { id: first.id, confirmed: true })
    assert.equal((await renter('19').get()).rows.length, 1)
    await invalid(renter('19').send('unpublish', { id: first.id }))
    const cars = renter('15')
    const vehicle = { property: rows[0].property, plate: 'XY010', vehicle: 'Test', colour: 'Blue' }
    await db.query(
      "UPDATE societies SET features=jsonb_set(features,'{15,parking}','false') WHERE slug='foechs'",
    )
    await invalid(cars.send('apply', { ...vehicle, bay: 'A5' }))
    const { id } = await cars.send('apply', vehicle)
    await invalid(cars.send('approve', { id }))
    await client('15').send('approve', { id })
    const state = await inspect(db, 'foechs', 'resident', owner)
    await command(db, 'foechs', 'resident', owner, {
      op: 'terminate',
      id: rows[0].person,
      property: vehicle.property,
      version: state.version,
    })
    assert.equal((await client('15').get()).items.find((i) => i.id === id).status, 'Revoked')
    await db.query(
      "UPDATE societies SET modules=jsonb_set(modules,'{15}','\"Disabled\"') WHERE slug='foechs'",
    )
    await invalid(client('15').get())
  })
})

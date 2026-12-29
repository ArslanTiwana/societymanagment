import test from 'node:test'
import { membership } from '../lib/membership/service.mjs'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { signIn } from '../lib/data.mjs'
import { generate, openSession } from '../lib/access/core.mjs'
import { inspect, command } from '../lib/access/service.mjs'
import { land } from '../lib/land/service.mjs'
import { registry } from '../lib/registry/service.mjs'
import { columns } from '../lib/registry/options.mjs'
import { dashboard } from '../lib/dashboard/service.mjs'
import { mutate } from '../lib/societies.mjs'
import { install } from '../lib/install.mjs'
import { today } from '../lib/org/model.mjs'

test('Unit isolation, validated imports, changes of title and live map links', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const root = await signIn(db, credentials)
  const get = (b = null, q = {}) => registry(db, 'foechs', 'office', root, q, b)
  const update = async (b) => get({ ...b, version: (await get()).version })
  const initial = await get()
  const flat = initial.items.find((p) => p.unit === 'Flat 101'),
    next = initial.items.find((p) => p.unit === 'Flat 102')
  assert.notEqual(flat.holder, next.holder)
  assert.equal(flat.building, next.building)
  assert.equal(flat.balance, 4200)
  assert.equal(next.balance, 3500)
  const renter = flat.leases[0].person
  const auth = await command(db, 'foechs', 'office', root, {
    op: 'reset',
    id: renter,
    version: initial.version,
  })
  const login = await openSession(db, 'foechs', 'resident', { username: auth.login, password: auth.secret })
  const resident = () => inspect(db, 'foechs', 'resident', login)
  const data = await resident()
  assert.deepEqual(
    data.properties.map((p) => p.id),
    [flat.id],
  )
  assert.deepEqual(
    data.records.map((p) => p.charge),
    [4200],
  )
  const otherBill = (await get(null, { item: next.id })).bills[0]
  await assert.rejects(
    () =>
      command(db, 'foechs', 'resident', login, {
        op: 'pay',
        version: data.version,
        id: otherBill.id,
        reference: 'Denied',
        amount: 200,
      }),
    (e) => e.status === 403,
  )
  await assert.rejects(() =>
    update({ op: 'charge', id: next.id, renter, title: 'Charge', amount: 200, due: today() }),
  )
  await update({ op: 'charge', id: flat.id, title: 'Owner only', amount: 200, due: today() })
  const bill = await update({
    op: 'charge',
    id: flat.id,
    renter,
    title: 'Renter only',
    amount: 650,
    due: today(),
  })
  const scoped = await resident()
  assert(scoped.records.some((r) => r.id === bill.bill && r.pay))
  assert(!scoped.records.some((r) => r.title === 'Owner only'))
  await command(db, 'foechs', 'resident', login, {
    op: 'pay',
    id: bill.bill,
    version: scoped.version,
    reference: 'Test flat payment',
    amount: 650,
  })
  await assert.rejects(
    () => registry(db, 'foechs', 'resident', login),
    (e) => e.status === 403,
  )
  const member = initial.members.find((m) => m.id === flat.holder)
  const header = columns(initial.rules.levels)
  const row = (ref, label) => [
    ref,
    'Plot',
    'Residential',
    '10 marla',
    member.login,
    '',
    '',
    'West',
    'V',
    '15',
    label,
  ]
  const rows = [
    header,
    row('TEST-1', 'Plot 501'),
    row('TEST-2', 'Plot 502'),
    row('Test 02', 'Plot 503'),
    row('TEST-4', 'plot 502'),
    row('TEST-5', ''),
  ]
  const uncertain = row('TEST-6', 'Plot 501')
  uncertain[9] = ''
  const mixed = await update({ op: 'preview', rows: [header, rows[1], uncertain] })
  assert.deepEqual(
    mixed.rows.map((r) => r.status),
    ['Duplicate', 'Duplicate'],
  )
  const ready = await update({ op: 'preview', rows })
  assert.deepEqual(
    ready.rows.map((r) => r.status),
    ['Ready', 'Duplicate', 'Duplicate', 'Duplicate', 'Error'],
  )
  assert.equal((await get()).items.length, initial.items.length)
  await assert.rejects(() => update({ op: 'import', rows, confirmed: [2, 3] }))
  const { count } = await update({ op: 'import', rows, confirmed: [2] })
  assert.equal(count, 1)
  assert.equal((await update({ op: 'preview', rows })).rows[0].status, 'Duplicate')
  await assert.rejects(() => update({ op: 'preview', rows: [header.slice(1), rows[1]] }))
  const p = (await get()).items.find((p) => p.reference === 'TEST-1')
  const plot = (name) => ({
    reference: 'REF-' + name,
    location: { Block: 'V', Street: '15', Property: 'Plot ' + name },
    type: 'Residential',
    size: '5 marla',
    kind: 'Plot',
  })
  const op = { op: 'split', sources: [p.id], reason: 'Approval 4', results: [plot('501A'), plot('501B')] }
  await assert.rejects(() => update({ ...op, sources: [flat.id] }))
  const map = await land(db, 'foechs', 'office', root)
  await land(
    db,
    'foechs',
    'office',
    root,
    {},
    {
      op: 'feature',
      kind: 'Plot',
      points: [
        [1, 2],
        [10, 4],
        [2, 20],
      ],
      name: 'Test',
      property: p.id,
      version: map.version,
    },
  )
  await db.query('INSERT INTO land_links VALUES ($1,$2,$3)', ['foechs', map.parcels[0].id, p.id])
  const split = await update(op)
  await assert.rejects(() => update(op))
  const merge = await update({
    op: 'merge',
    sources: split.outputs,
    reason: 'Approval 5',
    results: [plot('501X')],
  })
  const newMap = await land(db, 'foechs', 'office', root)
  assert(!newMap.features.some((f) => f.property === p.id))
  assert(newMap.parcels.find((x) => x.id === map.parcels[0].id).properties.includes(merge.id))
  assert((await get(null, { item: p.id })).parcels.length)
  const final = await get()
  assert(final.changes.find((c) => c.outputs.includes(merge.id)).inputs.includes(split.id))
  assert(final.items.find((x) => x.id === p.id).retired)
  const present = final.items.filter((p) => !p.retired)
  assert.equal(present.length, 22)
  assert.equal(
    (await dashboard(db, 'foechs', 'office', root, { metric: 'registered' })).total,
    present.length,
  )
  assert(!(await inspect(db, 'foechs', 'office', root)).properties.some((x) => x.id === p.id))
  await assert.rejects(
    () => get({ ...plot('Bad'), op: 'property', holder: member.id, version: initial.version }),
    (e) => e.status === 409,
  )
  await install(db)
  assert.equal((await get()).items.length, final.items.length)
  await mutate(db, root, 'societies', {
    slug: 'second',
    profile: { name: 'Second', city: 'Lahore', address: 'Office' },
    username: 'SecondOffice',
    password: generate(),
  })
  const other = (b = null, q = {}) => registry(db, 'second', 'office', root, q, b)
  const empty = await other()
  assert.deepEqual(empty.items, [])
  await assert.rejects(() => other(null, { item: flat.id }))
  const submit = async (input) =>
    membership(db, 'second', 'office', root, {}, { ...input, version: (await other()).version })
  const applicant = await submit({
    op: 'apply',
    name: 'Sample',
    type: 'Individual',
    idType: 'Passport',
    identity: 'TEST101',
  })
  await submit({ op: 'approve', id: applicant.id, login: member.login })
  const v = await other()
  const valid = await other({
    op: 'preview',
    version: v.version,
    rows: [
      columns(v.rules.levels),
      ['TEST-1', 'Plot', 'Residential', '10 marla', member.login, '', '', 'V', '15', 'Plot 501'],
    ],
  })
  assert.equal(valid.rows[0].status, 'Ready')
  await assert.rejects(() =>
    other({ ...plot('80'), op: 'property', version: v.version, holder: member.id }),
  )
  const employee = (await inspect(db, 'foechs', 'office', root)).employees.find(
    (e) => e.login === 'EMP-002',
  )
  const staffCred = await command(db, 'foechs', 'office', root, {
    op: 'reset',
    id: employee.id,
    version: final.version,
  })
  const staffToken = await openSession(db, 'foechs', 'staff', {
    username: staffCred.login,
    password: staffCred.secret,
  })
  const staff = (b = null) => registry(db, 'foechs', 'staff', staffToken, {}, b)
  await assert.rejects(
    () => staff(),
    (e) => e.status === 403,
  )
  await db.query('UPDATE access_people SET overrides=$2 WHERE id=$1', [employee.id, { '06:View': true }])
  const limited = await staff()
  assert(
    !limited.members.length && !limited.items.some((p) => p.shares || p.holder || p.leases || p.balance),
  )
  await assert.rejects(
    () => staff({ op: 'split', version: limited.version }),
    (e) => e.status === 403,
  )
  await db.query(
    "UPDATE societies SET modules=jsonb_set(modules,'{06}','\"Disabled\"') WHERE slug='foechs'",
  )
  await assert.rejects(
    () => get(),
    (e) => e.status === 403,
  )
})

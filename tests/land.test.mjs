import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { install } from '../lib/install.mjs'
import { signIn, one } from '../lib/data.mjs'
import { openSession, generate } from '../lib/access/core.mjs'
import { command, inspect } from '../lib/access/service.mjs'
import { mutate } from '../lib/societies.mjs'
import { land } from '../lib/land/service.mjs'
import { simplePolygon, registration, defaults } from '../lib/land/options.mjs'
import { hierarchy } from '../lib/land/location.mjs'
import { dashboard } from '../lib/dashboard/service.mjs'
test('Map validates corners and society levels', () => {
  assert.equal(
    simplePolygon([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]),
    true,
  )
  assert.equal(
    simplePolygon([
      [0, 0],
      [20, 0],
      [0, 10],
      [10, 10],
    ]),
    false,
  )
  assert.throws(() => hierarchy(['Block', 'Block', 'Property']))
  assert.throws(() => hierarchy(['Sector']))
})
test('Land edits, confidential originals, address links, restricted roles and tenant boundaries', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const root = await signIn(db, credentials)
  const get = (b = null, q = {}) => land(db, 'foechs', 'office', root, q, b)
  let v = await get()
  assert.equal(v.properties.length, 16)
  assert.equal(v.features.filter((f) => f.property).length, 16)
  assert.equal(v.parcels.length, 4)
  const change = async (b) => {
    const res = await get({ ...b, version: v.version })
    v = await get()
    return res
  }
  const shape = v.features.find((f) => f.property)
  const record = v.parcels.find((p) => p.properties.includes(shape.property))
  const property = v.properties.find((p) => p.id === shape.property)
  await change({
    op: 'feature',
    ...shape,
    points: [
      [0, 0],
      [10, 0],
      [0, 10],
    ],
  })
  await assert.rejects(
    () => get({ op: 'archive', id: shape.id, version: v.version - 1 }),
    (e) => e.status === 409,
  )
  await assert.rejects(() =>
    change({
      op: 'feature',
      ...shape,
      points: [
        [0, 0],
        [5, 0],
        [2, 0],
      ],
    }),
  )
  await change({ op: 'preferences', ...defaults, style: 'Blueprint' })
  assert.equal(v.preferences.style, 'Blueprint')
  const parcel = await change({
    ...record,
    id: null,
    op: 'parcel',
    khasra: 'X-100',
    properties: [shape.property],
  })
  await change({ op: 'location', id: shape.property, location: { Block: 'Test' } })
  const { Sector } = property.location
  await change({ op: 'rename', parent: { Sector }, level: 'Block', old: 'Test', name: 'Renamed' })
  assert(v.properties.find((p) => p.id === shape.property).address.includes('Block Renamed'))
  assert(v.parcels.find((p) => p.id === parcel.id).properties.includes(shape.property))
  const payload = Buffer.from('%PDF-1.5\nFile test bytes').toString('base64')
  const upload = async (kind) => {
    const { id } = await get({
      op: 'begin',
      title: 'Drawing',
      kind,
      parcel: record.id,
      mime: 'application/pdf',
      bytes: Buffer.from(payload, 'base64').length,
      filename: 'plan.pdf',
    })
    await assert.rejects(() => get({ op: 'finish', id }))
    await get({ op: 'chunk', id, part: 0, data: payload })
    await change({ op: 'finish', id })
    assert.equal((await get(null, { file: id, part: 0 })).data, payload)
    await assert.rejects(() => get({ op: 'chunk', id, part: 0, data: payload }))
    return id
  }
  const plan = await upload('Master plan')
  const restricted = await upload('Dispute')
  await change({ op: 'plan', id: plan, alignment: { ...registration, angle: 8 } })
  assert.equal(v.active_plan, plan)
  await change({ op: 'plan', id: await upload('Master plan'), alignment: registration })
  assert(v.files.some((f) => f.id === plan && f.alignment.angle === 8))
  const state = await inspect(db, 'foechs', 'office', root)
  const worker = state.employees.find((p) => p.login === 'EMP-002')
  const credentials2 = await command(db, 'foechs', 'office', root, {
    op: 'reset',
    id: worker.id,
    version: state.version,
  })
  const token = await openSession(db, 'foechs', 'staff', {
    username: credentials2.login,
    password: credentials2.secret,
  })
  const staff = (q = {}, b = null) => land(db, 'foechs', 'staff', token, q, b)
  await db.query('UPDATE access_people SET overrides=$2 WHERE id=$1', [worker.id, { '05:View': true }])
  const map = await staff()
  assert.equal(map.files.length, 2)
  assert(!map.parcels.length && !map.features.some((f) => f.parcel))
  await assert.rejects(
    () => staff({ file: restricted, part: 0 }),
    (e) => e.status === 403,
  )
  await assert.rejects(
    () => staff({}, { op: 'archive', version: v.version, id: shape.id }),
    (e) => e.status === 403,
  )
  await db.query('UPDATE access_people SET overrides=$2 WHERE id=$1', [
    worker.id,
    { '05:View': true, 'View land records': true },
  ])
  const survey = await staff()
  assert(!('owners' in survey.parcels[0]) && !('disputes' in survey.parcels[0]))
  assert(!survey.files.some((f) => f.id === restricted))
  await mutate(db, root, 'societies', {
    slug: 'east',
    profile: { name: 'East', city: 'Lahore', address: 'Office' },
    username: 'EastOffice',
    password: generate(),
  })
  const east = (b = null, q = {}) => land(db, 'east', 'office', root, q, b)
  const other = await east()
  assert.equal(other.properties.length, 0)
  await assert.rejects(() => east(null, { file: plan, part: 0 }))
  await assert.rejects(() => east({ ...shape, id: null, op: 'feature', version: other.version }))
  const society = await one(db, "SELECT rules,revision FROM societies WHERE slug='foechs'")
  const levels = ['Street', 'Property']
  await mutate(db, root, 'societies/foechs/rules', {
    revision: society.revision,
    key: 'properties',
    value: { ...society.rules.properties, levels },
  })
  assert.deepEqual((await dashboard(db, 'foechs', 'office', root)).levels, levels)
  assert.deepEqual(Object.keys((await get()).properties[0].location), levels)
  assert.deepEqual((await east()).levels, ['Block', 'Street', 'Property'])
  await install(db)
  assert.equal((await get()).parcels.length, 5)
  await db.query(
    "UPDATE societies SET modules=jsonb_set(modules,'{05}','\"Disabled\"') WHERE slug='foechs'",
  )
  await assert.rejects(
    () => get(),
    (e) => e.status === 403,
  )
})

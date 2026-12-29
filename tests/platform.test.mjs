import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { localDb } from '../scripts/local-db.mjs'
import { mutate, workspace } from '../lib/societies.mjs'
import { signIn, authenticate } from '../lib/data.mjs'
import { install } from '../lib/install.mjs'
import { validateRule } from '../lib/validation.mjs'
import { defaults } from '../lib/catalog.mjs'

const secret = () => randomBytes(20).toString('base64url')
test('Isolated offices and scoped platform operations', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const admin = await signIn(db, credentials)
  const initial = await workspace(db, admin)
  assert.equal(initial.work.filter((w) => !w.request_id && !w.snapshots.sample).length, 6)
  assert.equal(initial.work.filter((w) => w.request_id).length, 3)
  assert.equal(initial.directory[0].enabled, 40)
  assert.equal(await install(db, secret()), false)
  const password = secret()
  const input = {
    slug: 'other',
    profile: { name: 'East', city: 'Lahore', address: 'Office' },
    username: 'Chief',
    password,
  }
  await mutate(db, admin, 'societies', input)
  const other = await signIn(db, { society: 'other', username: 'Chief', password })
  const run = async (token, action, data, slug = 'foechs') => {
    const { society } = await workspace(db, token, slug)
    return mutate(db, token, 'societies/' + slug + '/' + action, { revision: society.revision, ...data })
  }
  const blocked = (fn, status) => assert.rejects(fn, (e) => e.status === status)
  await blocked(() => workspace(db, other, 'foechs'), 403)
  await blocked(() => mutate(db, other, 'societies/foechs/profile', {}), 403)
  await blocked(() => mutate(db, other, 'societies', input), 403)
  await blocked(() => mutate(db, other, 'platform', { name: 'Other' }), 403)
  await blocked(() => run(other, 'modules', { code: '17', state: 'Disabled' }, 'other'), 403)
  await run(other, 'features', { code: '17', key: 'qr', enabled: false }, 'other')
  assert.equal((await workspace(db, admin)).society.features['17'].qr, true)
  await run(admin, 'modules', { code: '17', state: 'Paused' }, 'other')
  await blocked(() => run(other, 'features', { code: '17', key: 'qr', enabled: true }, 'other'), 409)
  await blocked(() => run(admin, 'modules', { code: '09', state: 'Disabled' }), 409)
  await blocked(() => run(admin, 'modules', { code: '09', state: 'Paused' }), 409)
  const pwd = secret()
  await run(admin, 'administrator', { operation: 'reset', password: pwd })
  const local = await signIn(db, { society: 'foechs', username: 'OfficeAdmin', password: pwd })
  const charges = [{ kind: 'Fee', name: 'Updated', amount: 20000, days: 12 }]
  const applications = { requirements: ['Current dues paid'], documents: ['ID', 'NDC'] }
  await blocked(() => run(local, 'rules', { key: 'charges', value: charges }), 422)
  for (const [key, value] of Object.entries({
    charges,
    applications,
    calendar: defaults.calendar,
    approvals: defaults.approvals,
    complaints: defaults.complaints,
    properties: defaults.properties,
  })) {
    await run(local, 'rules', { key, value, policy: key === 'charges' ? 'future' : 'pending' })
  }
  const after = await workspace(db, local)
  const original = after.work.filter((w) => w.module === '09')
  assert.deepEqual(original[0].snapshots.charges, initial.society.rules.charges)
  assert.deepEqual(original[0].snapshots.applications, applications)
  assert.deepEqual((await workspace(db, other)).society.rules, defaults)
  assert.equal((await workspace(db, other)).directory.length, 1)
  for (const row of original)
    await run(local, 'work', { operation: 'resolve', id: row.id, resolution: 'Checked' })
  await run(admin, 'modules', { code: '09', state: 'Disabled' })
  await blocked(() => run(local, 'work', { operation: 'submit', module: '09', title: 'New entry' }), 409)
  await run(admin, 'modules', { code: '09', state: 'Enabled' })
  await run(local, 'work', { operation: 'submit', module: '09', title: 'New entry' })
  assert.deepEqual((await workspace(db, admin)).work[0].snapshots.charges, charges)
  await blocked(() => mutate(db, admin, 'societies/foechs/profile', { revision: 1 }), 409)
  await run(admin, 'administrator', { operation: 'replace', username: 'NewOfficer', password: secret() })
  assert.equal(await authenticate(db, local), null)
  await blocked(() => signIn(db, { society: 'foechs', username: 'OfficeAdmin', password: pwd }), 401)
  const result = await workspace(db, admin)
  assert.equal(result.officers.filter((a) => !a.retired_at).length, 1)
  assert(result.history.some((h) => h.username === 'OfficeAdmin'))
  assert(!JSON.stringify(result).includes(pwd))
  assert(!JSON.stringify(result).includes('digest'))
  await run(admin, 'administrator', { operation: 'reset', password: secret() }, 'other')
  assert.equal(await authenticate(db, other), null)
  const revised = secret()
  await mutate(db, admin, 'password', { current: credentials.password, password: revised })
  await install(db, credentials.password)
  assert.equal(await authenticate(db, admin), null)
  assert(await signIn(db, { ...credentials, password: revised }))
})
test('Disallow invalid dates, repeated levels and fractional rupees', () => {
  assert.throws(() => validateRule('calendar', { ...defaults.calendar, holidays: ['2027-02-29'] }))
  assert.throws(() => validateRule('properties', { ...defaults.properties, levels: ['Street', 'street'] }))
  assert.throws(() => validateRule('charges', [{ ...defaults.charges[0], amount: 1.5 }]))
})

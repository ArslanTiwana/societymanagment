import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { signIn } from '../lib/data.mjs'
import { openSession } from '../lib/access/core.mjs'
import { inspect, command } from '../lib/access/service.mjs'
import { cases, verifyCertificate } from '../lib/cases/service.mjs'
import { dashboard } from '../lib/dashboard/service.mjs'
import { shift } from '../lib/dashboard/options.mjs'

test('Certificates preserve application rules, restrict applicants, enforce dues and verify public status', async (t) => {
  const { db, close, credentials } = await localDb()
  t.after(close)
  const root = await signIn(db, credentials),
    slug = 'foechs'
  function client(surface, session) {
    const get = (q = {}, b = null) => cases(db, slug, surface, session, '11', q, b)
    return {
      get,
      post: async (op, values = {}) => get({}, { op, ...values, version: (await get()).version }),
    }
  }
  const office = client('office', root)
  const first = await office.get()
  const rejected = (p) => assert.rejects(p, (e) => [403, 404, 409, 422].includes(e.status))
  const find = async (id) => (await office.get()).items.find((i) => i.id === id)
  const login = async (username, surface = 'resident') => {
    const workspace = await inspect(db, slug, 'office', root)
    const id = [...workspace.members, ...workspace.employees].find((m) => m.login === username).id
    const { login, secret } = await command(db, slug, 'office', root, {
      op: 'reset',
      id,
      identity: true,
      version: workspace.version,
    })
    return client(surface, await openSession(db, slug, surface, { username: login, password: secret }))
  }
  assert.equal(first.types.length, 5)
  assert(first.items.some((i) => i.revoked_at))
  assert(first.items.some((i) => i.expires < first.day))
  const home = first.properties.find((p) => p.address.endsWith('House 86')).id
  const plot = first.properties.find((p) => p.address.endsWith('Plot 127')).id
  const other = first.properties.find((p) => p.address.endsWith('House 205')).id
  const owner = await login('1025'),
    renter = await login('1025-R01')
  await rejected(owner.post('apply', { type: 'ownership', property: other }))
  await rejected(renter.post('apply', { type: 'ownership', property: home }))
  await rejected(renter.post('apply', { type: 'residence', property: plot }))
  await rejected(office.post('apply', { type: 'NOC', property: plot }))
  await rejected(office.post('apply', { type: 'possession', property: home }))
  const handover = first.handovers.find((h) => h.reference === 'FO09-001')
  assert(handover)
  const possession = await office.post('apply', { type: 'possession', property: handover.property })
  await office.post('approve', possession)
  assert((await find(possession.id)).letter.lines.some(([, v]) => v === handover.reference))
  assert.deepEqual((await office.get()).handovers, first.handovers)
  const residence = await renter.post('apply', { type: 'residence', property: home })
  await rejected(renter.post('approve', residence))
  await office.post('approve', residence)
  assert((await renter.get({ pdf: residence.id })).item.letter.lines.some(([, v]) => v === 'Ground floor'))
  await rejected(owner.get({ pdf: residence.id }))
  const ndc = await office.post('apply', { type: 'NDC', property: home })
  await rejected(office.post('approve', ndc))
  await office.post('reject', { ...ndc, reason: 'Unpaid dues' })
  assert.equal((await find(ndc.id)).status, 'Rejected')
  const ownership = await owner.post('apply', { type: 'ownership', property: home })
  await office.post('approve', ownership)
  assert.equal((await find(ownership.id)).letter.lines.filter(([k]) => k === 'Registered share').length, 2)
  const pending = await owner.post('apply', { type: 'NOC', property: plot, purpose: 'Utility' })
  const department = first.departments[0]
  const rules = {
    type: 'NOC',
    name: 'No Objection Certificate',
    days: 2,
    fee: 100,
    documents: ['Application'],
    departments: [department],
    steps: ['HOD', 'Society Super Admin'],
    active: true,
    pending: false,
  }
  await rejected(owner.post('type', rules))
  await rejected(office.post('type', { ...rules, fee: 0.5 }))
  await office.post('type', rules)
  assert.equal((await find(pending.id)).data.rules.fee, 0)
  const request = { type: 'NOC', property: plot, purpose: 'Construction' }
  await rejected(owner.post('apply', request))
  await rejected(office.post('apply', request))
  const doc = {
    label: 'Application',
    name: 'application.pdf',
    data: Buffer.from('%PDF-1.4\n%%EOF').toString('base64'),
  }
  const direct = await office.post('apply', { ...request, documents: [doc] })
  const online = await owner.post('apply', { ...request, documents: [doc] })
  assert.deepEqual((await find(direct.id)).data.rules, (await find(online.id)).data.rules)
  await office.post('type', { ...rules, pending: true })
  assert.equal((await find(pending.id)).data.rules.fee, 100)
  await rejected(office.post('verify', pending))
  await owner.post('attach', { ...pending, documents: [doc] })
  const attached = (await find(pending.id)).documents[0]
  await rejected(renter.get({ item: pending.id, document: attached.id }))
  await rejected(
    owner.post('attach', {
      ...pending,
      documents: [{ ...doc, data: Buffer.from('invalid').toString('base64') }],
    }),
  )
  assert.equal((await owner.get({ item: pending.id, document: attached.id })).mime, 'application/pdf')
  await office.post('verify', pending)
  await rejected(office.post('approve', pending))
  await office.post('clear', { ...pending, department, reference: 'DPT-1' })
  await rejected(office.post('approve', pending))
  await office.post('receipt', { ...pending, reference: 'PAY-1', amount: 100 })
  await rejected(office.post('receipt', { ...online, reference: 'PAY-1', amount: 100 }))
  await owner.post('attach', { ...pending, documents: [{ ...doc, name: 'supplement.pdf' }] })
  await rejected(office.post('approve', pending))
  await office.post('verify', pending)
  const result = await office.post('approve', pending)
  assert(result.intermediate)
  await office.post('approve', pending)
  const issued = await find(pending.id)
  assert.equal(issued.expires, shift(first.day, 1))
  assert.equal(issued.history.length >= 6, true)
  const token = issued.verification.split('/').at(-1)
  const verify = (day) => verifyCertificate(db, slug, token, day)
  const publicView = await verify()
  assert.equal(publicView.status, 'Valid')
  assert.deepEqual(Object.keys(publicView).sort(), [
    'expires',
    'issued',
    'reference',
    'society',
    'status',
    'title',
  ])
  assert.equal(await verifyCertificate(db, 'another', token), null)
  assert.equal(await verifyCertificate(db, slug, '0'.repeat(64)), null)
  assert.equal((await verify(issued.expires)).status, 'Valid')
  assert.equal((await verify(shift(issued.expires, 1))).status, 'Expired')
  await rejected(owner.post('revoke', { ...pending, reason: 'Holder' }))
  await office.post('revoke', { ...pending, reason: 'Incorrect application' })
  assert.equal((await verify()).status, 'Revoked')
  assert.equal((await find(pending.id)).reference, issued.reference)
  await rejected(office.post('approve', pending))
  await office.post('receipt', { ...online, reference: 'PAY-2', amount: 100 })
  await office.post('type', { ...rules, pending: true, fee: 50 })
  await rejected(office.post('receipt', { ...online, reference: 'PAY-3', amount: 50 }))
  await office.post('receipt', { ...online, reference: 'PAY-3', amount: -50 })
  assert.equal(
    (await find(online.id)).data.receipts.reduce((n, r) => n + r.amount, 0),
    50,
  )
  assert.equal((await find(pending.id)).data.rules.fee, 100)
  const receipts = await dashboard(db, slug, 'office', root, {
    metric: 'verified',
    from: first.day,
    to: first.day,
  })
  for (const [id, ref] of [
    [pending.id, 'PAY-1'],
    [online.id, 'PAY-2'],
    [online.id, 'PAY-3'],
  ]) {
    assert(receipts.items.some((p) => p.link === 'certificates/' + id && p.title === ref))
  }
  const custom = {
    ...rules,
    type: null,
    name: 'Utility service certificate',
    documents: [],
    departments: [],
    fee: 0,
    steps: [],
  }
  await office.post('type', custom)
  const type = (await office.get()).types.at(-1).id
  const extra = await owner.post('apply', { type, property: plot })
  await office.post('approve', extra)
  assert.equal((await find(extra.id)).title, custom.name)
  await office.post('type', { ...custom, type, active: false })
  await rejected(owner.post('apply', { type, property: plot }))
})

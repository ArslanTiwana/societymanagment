import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { signIn } from '../lib/data.mjs'
import { inspect, command } from '../lib/access/service.mjs'
import { openSession } from '../lib/access/core.mjs'
import { cases } from '../lib/cases/service.mjs'
import { allocate, kinds, rulesFor } from '../lib/transfers/title.mjs'

const invalid = (fn) => assert.rejects(fn, (e) => [403, 404, 409, 422].includes(e.status))
test('Transfer shares preserve unaffected co-owners and add an heir’s prior interest', () => {
  const original = { shares: { a: 7500, b: 2500 } }
  const recipients = [
    { id: 'b', share: 2500 },
    { id: 'c', share: 5000 },
  ]
  assert.deepEqual(allocate(original, 'Inheritance', 'a', recipients), { b: 5000, c: 5000 })
  assert.deepEqual(allocate(original, 'Gift', 'b', [{ id: 'c', share: 1500 }]), {
    a: 7500,
    b: 1000,
    c: 1500,
  })
  assert.throws(() => allocate(original, 'Inheritance', 'a', recipients.slice(0, 1)))
  assert.throws(() => allocate(original, 'Partial', 'b', recipients))
  assert.throws(() => allocate(original, 'Sale', 'a', [{ id: 'c', share: 9999 }]))
  assert.throws(() => allocate(original, 'Partial', 'a', [{ id: 'c', share: 1.25 }]))
  assert.deepEqual(original.shares, { a: 7500, b: 2500 })
})

test('Sale, gift, partial, inheritance and file registration enforce approval, documents and live NDCs', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const slug = 'foechs',
    token = await signIn(db, credentials)
  const client = (code, surface = 'office', session = token) => {
    const service = (body) => cases(db, slug, surface, session, code, {}, body)
    const get = () => service(null)
    const post = async (op, fields = {}) => service({ ...fields, op, version: (await get()).version })
    return { get, post, find: async (id) => (await get()).items.find((i) => i.id === id) }
  }
  const access = () => inspect(db, slug, 'office', token)
  const manage = async (op, args) =>
    command(db, slug, 'office', token, { op, ...args, version: (await access()).version })
  const x = client('10'),
    cert = client('11')
  const office = await x.get(),
    today = office.day
  const idFor = (login) => office.owners.find((p) => p.login === login).id
  const member = idFor('1025'),
    farah = idFor('2040'),
    asim = idFor('2051')
  const application = office.items.find((i) => i.reference === 'FO10-001')
  assert(application)
  const verify = async (id, fields = {}) =>
    x.post('verify', {
      id,
      deed: 'B-50',
      verified: true,
      checked: (await x.find(id)).data.rules.documents,
      originals: true,
      ...fields,
    })
  const ndcFor = async (id) => {
    const { id: ndc } = await cert.post('apply', { type: 'NDC', transfer: id })
    await cert.post('approve', { id: ndc })
    return ndc
  }
  const schedule = async (id, ndc) =>
    x.post('schedule', { id, ndc, day: today, time: '00:00', location: 'Central office' })
  const complete = (id) => x.post('complete', { id, confirmed: true })
  async function process(id) {
    await verify(id)
    await schedule(id, await ndcFor(id))
    await x.post('approve', { id })
    await complete(id)
  }
  const id = application.id
  // The account-management endpoint cannot skip the transfer review by injecting fields.
  await invalid(() =>
    manage('transfer', {
      mode: 'sale',
      property: application.property,
      holder: member,
      shares: [{ id: member, share: 10000 }],
      verified: { shares: { [member]: 10000 } },
    }),
  )
  const employee = (await access()).employees.find((p) => p.login === 'EMP-002')
  const employeePassword = await manage('reset', { id: employee.id })
  const employeeToken = await openSession(db, slug, 'staff', {
    username: employeePassword.login,
    password: employeePassword.secret,
  })
  await invalid(() => client('10', 'staff', employeeToken).get())
  const pos = client('09')
  const pending = await pos.post('apply', { property: application.property, allotment: 'QA-ALLOT' })
  const billing = await db.prisma.resident_records.create({
    data: {
      society: slug,
      property: application.property,
      person: application.applicant,
      kind: 'Booking',
      title: 'Reserved hall',
      status: 'Confirmed',
      due_at: new Date(Date.now() + 86400000),
      charge: 2000,
      paid: 2000,
      refund_percent: 60,
    },
  })
  const another = await db.prisma.resident_records.create({
    data: {
      society: slug,
      property: office.properties.find(
        (p) => p.holder === application.applicant && p.id !== application.property,
      ).id,
      person: application.applicant,
      kind: 'Booking',
      title: 'Football pitch',
      status: 'Confirmed',
      due_at: new Date(Date.now() + 86400000),
      charge: 500,
      paid: 500,
      refund_percent: 0,
    },
  })
  await invalid(() => verify(id, { checked: [] }))
  await invalid(() => verify(id, { originals: false }))
  await verify(id)
  await invalid(() => schedule(id, member))
  const ndc = await ndcFor(id)
  await schedule(id, ndc)
  await invalid(() => complete(id))
  await x.post('approve', { id })
  await cert.post('revoke', { id: ndc, reason: 'Issuer withdrew' })
  await invalid(() => complete(id))
  await x.post('renew', { id, ndc: await ndcFor(id) })
  await complete(id)
  await invalid(() => complete(id))
  const done = await x.find(id)
  assert(done.issued && done.letter && Array.isArray(done.history) && done.status === 'Completed')
  assert.equal(
    (await x.get()).properties.find((p) => p.id === application.property).holder,
    application.data.after.holder,
  )

  const migrated = await pos.find(pending.id)
  assert.equal(migrated.applicant, application.data.after.holder)
  assert.equal(migrated.status, 'Pending')
  assert(migrated.history.some((e) => e.event.includes(application.reference)))
  const row = await db.prisma.resident_records.findUnique({ where: { id: billing.id } })
  assert.equal(row.status, 'Cancelled')
  assert.equal(row.refund_due, 1200)
  assert.equal(
    (await db.prisma.resident_records.findUnique({ where: { id: another.id } })).status,
    'Confirmed',
  )
  const plot = office.properties.find((p) => p.address.endsWith('Plot 127'))
  const credential = await manage('reset', { id: member, identity: true })
  const owner = client(
    '10',
    'resident',
    await openSession(db, slug, 'resident', { username: credential.login, password: credential.secret }),
  )
  await invalid(() =>
    owner.post('apply', { kind: 'Sale', property: application.property, proposal: 'Invalid' }),
  )
  const enrollment = await owner.post('apply', {
    kind: 'Partial',
    property: plot.id,
    proposal: 'Share with Farah',
  })
  await invalid(() => owner.post('approve', { id: enrollment.id }))
  await invalid(() => owner.post('apply', { kind: 'Sale', property: plot.id, proposal: 'Repeat' }))
  await x.post('parties', {
    id: enrollment.id,
    from: member,
    recipients: [{ id: farah, share: 3050 }],
    holder: member,
  })
  await process(enrollment.id)
  const current = async () => (await x.get()).properties.find((p) => p.id === plot.id)
  assert.deepEqual((await current()).shares, { [member]: 6950, [farah]: 3050 })
  const gift = await x.post('apply', {
    kind: 'Gift',
    property: plot.id,
    from: farah,
    recipients: [{ id: asim, share: 1000 }],
    holder: member,
  })
  await process(gift.id)
  assert.deepEqual((await current()).shares, { [member]: 6950, [farah]: 2050, [asim]: 1000 })

  const file = office.files.find((f) => f.reference === 'FO08-002')
  const transfer = await x.post('apply', {
    kind: 'File',
    file: file.id,
    holder: member,
    recipients: [{ id: member, share: 10000 }],
  })
  const payments = await db.prisma.booking_payments.findMany({ where: { file_id: file.id } })
  const rules = Object.fromEntries(kinds.map((k) => [k, rulesFor({}, k)]))
  rules.File.fee = 12000
  await x.post('configure', { rules, pending: true })
  await invalid(() => verify(transfer.id))
  await verify(transfer.id, { receipt: 'FC-100', paidOn: today })
  await invalid(() => schedule(transfer.id, ndc))
  await schedule(transfer.id, await ndcFor(transfer.id))
  await x.post('approve', { id: transfer.id })
  await complete(transfer.id)
  assert.deepEqual((await x.get()).files.find((f) => f.id === file.id).holder, member)
  assert.deepEqual(await db.prisma.booking_payments.findMany({ where: { file_id: file.id } }), payments)
  assert.equal(await db.prisma.booking_holders.count({ where: { file_id: file.id } }), 2)
  const house = office.properties.find((p) => p.address.endsWith('House 86'))
  const renter = (await access()).members.find((p) => p.login === '1025-R01')
  await manage('death', { id: member })
  await assert.rejects(
    () => owner.get(),
    (e) => e.status === 401,
  )
  await manage('departed', { id: renter.id, property: house.id })
  const inherit = {
    kind: 'Inheritance',
    property: house.id,
    from: member,
    holder: farah,
    recipients: [
      { id: farah, share: 1500 },
      { id: asim, share: 4500 },
    ],
  }
  await invalid(() => x.post('apply', { ...inherit, recipients: inherit.recipients.slice(0, 1) }))
  const heir = await x.post('apply', inherit)
  await verify(heir.id)
  await x.post('approve', { id: heir.id })
  await complete(heir.id)
  const result = await access()
  const transferred = result.properties.find((p) => p.id === house.id)
  assert.equal(transferred.holder, farah)
  assert.deepEqual(transferred.shares, { [farah]: 5500, [asim]: 4500 })
  assert.equal(result.links.find((l) => l.person === renter.id).state, 'vacated')
  assert(result.members.find((p) => p.id === renter.id).login.startsWith('2040-R'))
  assert(result.links.some((l) => l.property === house.id && l.state === 'confirm'))
  const refusal = await x.post('apply', {
    kind: 'Inheritance',
    property: plot.id,
    from: member,
    holder: farah,
    recipients: [{ id: farah, share: 6950 }],
  })
  await x.post('reject', { id: refusal.id, reason: 'Incorrect shares' })
  assert.equal((await current()).holder, member)
  assert.equal((await x.find(refusal.id)).status, 'Rejected')
})

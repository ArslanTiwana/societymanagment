import test from 'node:test'
import assert from 'node:assert/strict'
import { compareArea, blockers, propertyChecks, fileChecks } from '../lib/possession/area.mjs'

test('Possession area adjustments use the recorded unit, separate rates and exact whole rupees', () => {
  const rates = { unit: 'sq ft', chargeRate: 500, refundRate: 500 }
  const amount = (measured, terms = rates) => compareArea({ allotted: 2000, measured }, terms)
  assert.equal(amount(2020).amount, 10000)
  assert.equal(amount(2020).kind, 'Charge')
  assert.equal(amount(1980).amount, 10000)
  assert.equal(amount(1980).kind, 'Refund')
  assert.equal(amount(1980, { ...rates, refundRate: 400 }).amount, 8000)
  assert.equal(amount(2000).kind, 'None')
  assert.equal(amount(2000.01, { ...rates, chargeRate: 50 }).amount, 1)
  assert.equal(amount(2000.03).amount, 15)
  for (const invalid of [null, '', '2e3', 0, -1, '-9.03', 2000.001, 999999999, NaN])
    assert.throws(() => amount(invalid))
  assert.throws(() => amount(2001, { ...rates, unit: 'bad' }))
  assert.throws(() => amount(2001, { ...rates, chargeRate: 0.2 }))
  const dues = { balance: 8000, arrears: 2000, fileBalance: 40000, fileDue: 500 }
  assert.deepEqual(blockers({ bills: propertyChecks[0], file: fileChecks[0] }, dues), {
    property: 8000,
    file: 500,
  })
  assert.deepEqual(blockers({ bills: propertyChecks[1], file: fileChecks[1] }, dues), {
    property: 2000,
    file: 40000,
  })
  assert.deepEqual(blockers({ bills: propertyChecks[2], file: fileChecks[2] }, dues), {
    property: 0,
    file: 0,
  })
})

import { localDb } from '../scripts/local-db.mjs'
import { signIn } from '../lib/data.mjs'
import { command, inspect } from '../lib/access/service.mjs'
import { openSession, generate } from '../lib/access/core.mjs'
import { cases } from '../lib/cases/service.mjs'
import { mutate } from '../lib/societies.mjs'
import { shift } from '../lib/dashboard/options.mjs'
import { install } from '../lib/install.mjs'

test('Owner application, measured charges and refund, financial gates, handover and scoped letters', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const slug = 'foechs',
    root = await signIn(db, credentials)
  const client = (surface = 'office', token = root, society = slug) => {
    const get = (q = {}, b = null) => cases(db, society, surface, token, '09', q, b)
    const send = async (op, values = {}) => get({}, { op, version: (await get()).version, ...values })
    return { get, send, token }
  }
  const { get, send } = client()
  const resident = async (login) => {
    const state = await inspect(db, slug, 'office', root)
    const id = state.members.find((m) => m.login === login).id
    const { secret } = await command(db, slug, 'office', root, {
      op: 'reset',
      id,
      identity: true,
      version: state.version,
    })
    return client(
      'resident',
      await openSession(db, slug, 'resident', { username: login, password: secret }),
    )
  }
  const invalid = (work) => assert.rejects(work, (e) => [403, 404, 409, 422].includes(e.status))
  const owner = await resident('1025'),
    other = await resident('2040'),
    family = await resident('1025-01')
  await invalid(() => family.get())
  const v = await get(),
    day = v.day
  const plot = v.properties.find((p) => p.address.endsWith('Plot 127'))
  const request = { property: plot.id, allotment: 'AL-001' }
  const policy = {
    ...v.policy,
    chargeRate: 500,
    refundRate: 500,
    fee: 0,
    documents: [],
    conditions: ['Check boundaries'],
  }
  const publish = (rules, policy = 'future') => send('configure', { rules, policy })
  await publish(policy)
  await invalid(() => owner.send('configure', { rules: policy, policy: 'pending' }))
  const info = async (id) => (await get()).items.find((c) => c.id === id)
  const { id } = await owner.send('apply', request)
  const run = (op, b) => send(op, { id, ...b })
  await publish({ ...policy, documents: ['Allotment letter'] }, 'pending')
  await invalid(() => run('approve'))
  const attachment = {
    name: 'plot.pdf',
    label: 'Allotment letter',
    data: Buffer.from('%PDF-1.7 test').toString('base64'),
  }
  await owner.send('attach', { id, documents: [attachment] })
  const document = (await info(id)).documents[0].id
  assert.equal((await owner.get({ item: id, document })).name, 'plot.pdf')
  await invalid(() => other.get({ item: id, document }))
  const appoint = { date: day, time: '10:00', place: 'Plot gate' }
  const survey = { allotted: 2000, measured: 2020, surveyor: 'Survey office', date: day }
  const confirm = { conditions: policy.conditions }
  const handover = { confirmed: true, date: day, recipient: 'Owner', reference: 'HO-1' }
  const billCount = () =>
    db.prisma.resident_records.count({ where: { society: slug, property: plot.id, kind: 'Bill' } })
  await invalid(() => owner.send('apply', request))
  await invalid(() => other.send('apply', request))
  await invalid(() => owner.send('approve', { id }))
  await invalid(() => run('schedule', appoint))
  await run('approve')
  await invalid(() => run('measure', survey))
  await run('schedule', { ...appoint, date: shift(day, 1) })
  await invalid(() => run('measure', survey))
  await run('schedule', appoint)
  await run('measure', survey)
  assert.equal((await info(id)).data.measurement.amount, 10000)
  await invalid(() => run('post'))
  assert.equal(await billCount(), 0)
  await run('approveAdjustment')
  await run('measure', { ...survey, measured: 2010 })
  await invalid(() => run('post'))
  await run('rejectAdjustment', { reason: 'Repeat survey' })
  await run('measure', survey)
  await run('approveAdjustment')
  await publish({ ...policy, chargeRate: 600 })
  assert.equal((await info(id)).data.measurement.rate, 500)
  await publish({ ...policy, chargeRate: 700 }, 'pending')
  assert.equal((await info(id)).data.measurement.amount, 14000)
  await invalid(() => run('post'))
  await run('approveAdjustment')
  await run('post')
  await invalid(() => run('post'))
  assert.equal(await billCount(), 1)
  await invalid(() => run('measure', survey))
  await invalid(() => run('clear', confirm))
  const bill = (await info(id)).data.posting.bill
  const pay = async (id, amount) =>
    db.prisma.resident_records.update({ where: { id }, data: { paid: amount, status: 'Paid' } })
  await command(db, slug, 'resident', owner.token, {
    version: (await owner.get()).version,
    op: 'pay',
    id: bill,
    amount: 14000,
    reference: 'AL-001-area',
  })
  await invalid(() => run('clear', confirm))
  const receipt = await db.prisma.access_payments.findFirst({ where: { society: slug, bill } })
  await command(db, slug, 'office', root, {
    op: 'reviewPayment',
    version: (await get()).version,
    id: receipt.id,
    decision: 'Approve',
  })
  await invalid(() => run('clear', { conditions: [] }))
  await run('clear', confirm)
  const newly = await db.prisma.resident_records.create({
    data: {
      society: slug,
      property: plot.id,
      person: plot.holder,
      payer: plot.holder,
      kind: 'Bill',
      title: 'Maintenance',
      principal: 300,
      penalty: 0,
      waived_penalty: 0,
      charge: 300,
    },
  })
  await invalid(() => run('handover', handover))
  await pay(newly.id, 300)
  await invalid(() => run('handover', { ...handover, confirmed: false }))
  await run('handover', handover)
  assert.equal((await info(id)).issued, day)
  assert.equal((await get()).properties.find((p) => p.id === plot.id).facts.awaiting, false)
  assert.equal((await owner.get({ pdf: id })).item.letter.title, 'Possession letter')
  assert.equal((await owner.get()).items.find((i) => i.id === id).data.handover.officer, undefined)
  await invalid(() => other.get({ pdf: id }))
  await invalid(() => run('handover', handover))
  await invalid(() => send('apply', request))
  const second = v.properties.find((p) => p.reference === 'FO06-PLOT-16')
  await publish({ ...policy, fee: 1500, bills: propertyChecks[2] })
  const { id: refund } = await send('apply', { property: second.id, allotment: 'ORIGINAL' })
  const next = (op, b) => send(op, { id: refund, ...b })
  await next('approve')
  await next('schedule', appoint)
  await next('measure', { ...survey, measured: 1980 })
  await next('approveAdjustment')
  await next('post', { account: 'Bank', reference: 'Bank-001' })
  await invalid(() => next('post', { account: 'Bank', reference: 'Bank-001' }))
  const refundData = (await info(refund)).data
  assert.equal(
    (await db.prisma.financial_activity.findFirst({ where: { id: refundData.posting.expense } })).amount,
    10000,
  )
  await invalid(() => next('clear', confirm))
  await pay(refundData.feeBill, 1500)
  await next('clear', confirm)
  await next('handover', handover)
  const id2 = (
    await send('apply', {
      property: v.properties.find((p) => p.address.endsWith('Plot 308')).id,
      allotment: 'AL-003',
    })
  ).id
  await send('reject', { id: id2, reason: 'Wrong record' })
  assert.equal((await info(id2)).status, 'Rejected')
  await mutate(db, root, 'societies', {
    slug: 'orchard',
    profile: { name: 'Orchard', city: 'Lahore', address: 'Office' },
    username: 'Manager',
    password: generate(),
  })
  const tenant = client('office', root, 'orchard')
  assert.equal((await tenant.get()).policy.chargeRate, 0)
  await invalid(() => tenant.get({ pdf: id }))
  await invalid(() => tenant.send('apply', request))
  await install(db)
  assert.equal((await info(id)).issued, day)
})

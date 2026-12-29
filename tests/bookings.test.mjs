import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { install } from '../lib/install.mjs'
import { signIn } from '../lib/data.mjs'
import { mutate, workspace } from '../lib/societies.mjs'
import { command, inspect } from '../lib/access/service.mjs'
import { generate, openSession } from '../lib/access/core.mjs'
import { membership } from '../lib/membership/service.mjs'
import { registry } from '../lib/registry/service.mjs'
import { dashboard } from '../lib/dashboard/service.mjs'
import { bookings } from '../lib/bookings/service.mjs'
import { ballotColumns, scheduleFor } from '../lib/bookings/terms.mjs'

const denied = (fn) => assert.rejects(fn, (e) => e.status === 403)
const conflict = (fn) => assert.rejects(fn, (e) => e.status === 409)
const invalid = (fn) => assert.rejects(fn, (e) => [404, 409, 422].includes(e.status))
const shift = (day, days) => new Date(Date.parse(day) + days * 86400000).toISOString().slice(0, 10)
const terms = { total: 700000, down: 100000, count: 6, interval: 1, late: 1000, grace: 5 }
const strip = (rows) => rows.map(({ index, due, amount }) => ({ index, due, amount }))

test('Bookings, file transfer, payment attribution and external allotment across offices', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const root = await signIn(db, credentials)
  const slug = 'orchard'
  const officer = { username: 'OrchardOffice', password: generate() }
  await mutate(db, root, 'societies', {
    slug,
    profile: { name: 'Orchard', city: 'Rawalpindi', address: 'Office' },
    ...officer,
  })
  // Standalone booking register. Transfers with an NDC are exercised in transfers.test.mjs.
  await mutate(db, root, 'societies/' + slug + '/modules', {
    code: '10',
    state: 'Disabled',
    revision: (await workspace(db, root, slug)).society.revision,
  })
  const local = await signIn(db, { society: slug, ...officer })
  function client(service) {
    const get = (query = {}, body = null) => service(db, slug, 'office', local, query, body)
    return { get, post: async (op, fields) => get({}, { op, ...fields, version: (await get()).version }) }
  }
  const { get, post } = client(bookings)
  const members = client(membership)
  const plots = client(registry)
  const detail = (item) => get({ item })
  const file = async (id) => (await get()).files.find((f) => f.id === id)
  const metric = async (metric) => dashboard(db, slug, 'office', local, { metric })
  const toggle = async (state) =>
    mutate(db, root, 'societies/' + slug + '/modules', {
      code: '08',
      state,
      revision: (await workspace(db, root, slug)).society.revision,
    })
  const join = async (n) => {
    const { id } = await members.post('apply', {
      name: 'Test member ' + n,
      type: 'Individual',
      idType: 'Passport',
      identity: 'EXAMPLE08' + n,
    })
    await members.post('approve', { id })
    return id
  }
  await denied(() => bookings(db, 'foechs', 'office', local))
  await toggle('Disabled')
  await denied(() => get())
  await toggle('Enabled')
  const oldHolder = await join(1),
    newHolder = await join(2),
    third = await join(3)
  const { day, levels, version } = await get()
  const past = shift(day, -140)
  const future = shift(day, 1)
  const firstTerms = scheduleFor(terms, past)
  const name = 'Six months'
  const { id: planId } = await post('plan', { name, ...terms })
  await conflict(() => get({}, { op: 'plan', version, name: 'Stale', ...terms }))
  await invalid(() => post('plan', { name: 'Fractional', ...terms, total: 2000.5 }))
  await invalid(() => post('plan', { name: 'Bad interval', ...terms, interval: 0 }))
  const application = (reference, holder = oldHolder, booked = day) => ({
    reference,
    holder,
    category: 'Residential',
    size: '10 marla',
    booked,
    planId,
    plan: terms,
    schedule: scheduleFor(terms, booked),
  })
  await invalid(() => post('book', application('F-FUTURE', oldHolder, future)))
  await invalid(() => post('book', { ...application('F-BAD'), schedule: firstTerms.slice(1) }))
  const original = application('F-01', oldHolder, past)
  const { id: first } = await post('book', original)
  assert.equal((await file(first)).status, 'Pending')
  assert.equal((await metric('queue2')).total, 1)
  await conflict(() => toggle('Paused'))
  await invalid(() => post('book', application('f-01')))
  await invalid(() =>
    post('transfer', { id: first, holder: newHolder, since: day, reference: 'PREMATURE' }),
  )
  await post('reject', { id: first, reason: 'Correct details' })
  const rejected = await file(first)
  assert.equal(rejected.status, 'Rejected')
  assert.equal(rejected.reason, 'Correct details')
  await invalid(() => post('approve', { id: first }))
  await post('book', { ...original, id: first })
  assert.equal((await file(first)).status, 'Pending')
  await post('approve', { id: first })
  await invalid(() => post('approve', { id: first }))
  assert.equal((await file(first)).status, 'Booked')
  assert.equal((await metric('queue2')).total, 0)
  assert.equal((await metric('registered')).total, 0)
  assert.equal((await detail(first)).allotment, null)
  assert.deepEqual(strip((await detail(first)).schedule), firstTerms)

  const approve = async (data) => {
    const { id } = await post('book', data)
    await post('approve', { id })
    return id
  }
  const second = await approve(application('F-02', newHolder))
  const customized = application('F-03', newHolder)
  customized.plan = { ...terms, late: 2500 }
  customized.schedule[1].due = shift(customized.schedule[1].due, 3)
  const thirdFile = await approve(customized)
  const baseSchedule = scheduleFor(terms, day)
  const revised = structuredClone(baseSchedule)
  revised[1].due = shift(revised[1].due, 1)
  await post('schedule', { id: second, schedule: revised })
  const changed = structuredClone(revised)
  changed[2].amount++
  await invalid(() => post('schedule', { id: second, schedule: changed }))
  await post('plan', { id: planId, name, ...terms, late: 4000, interval: 3 })
  await post('archive', { id: planId, archived: true })
  await invalid(() => post('book', application('F-04')))
  assert.deepEqual(strip((await detail(second)).schedule), revised)
  assert.deepEqual(strip((await detail(thirdFile)).schedule), customized.schedule)
  assert.equal((await file(first)).plan.late, terms.late)
  assert.equal((await file(second)).plan.interval, terms.interval)
  assert.equal((await file(thirdFile)).plan.late, 2500)
  assert.equal((await get()).plans.find((x) => x.id === planId).late, 4000)
  assert((await get()).plans.find((x) => x.id === planId).archived)
  await post('archive', { id: planId, archived: false })

  // The first holder pays a split down payment and two installments. One of the
  // receipts is entered after transfer using its original date and payer.
  const pay = (index, amount, paidOn, payer, reference) =>
    post('pay', { id: first, index, amount, paidOn, payer, reference, channel: 'Bank' })
  await pay(0, 60000, past, oldHolder, 'R-1')
  assert.equal((await file(first)).paid, 60000)
  await invalid(() => pay(0, 1000, past, oldHolder, 'r-1'))
  await invalid(() => pay(0, 40001, past, oldHolder, 'R-2'))
  await invalid(() => pay(0, 1.5, past, oldHolder, 'R-2'))
  await invalid(() => pay(0, 1, shift(past, -1), oldHolder, 'R-2'))
  await invalid(() => pay(0, 1, future, oldHolder, 'R-2'))
  await pay(0, 40000, past, oldHolder, 'R-2')
  await pay(1, 100000, firstTerms[1].due, oldHolder, 'R-3')
  const move = (holder, since, reference) => post('transfer', { id: first, holder, since, reference })
  await invalid(() => move(oldHolder, day, 'X-1'))
  await invalid(() => move(newHolder, past, 'X-1'))
  await invalid(() => move(newHolder, future, 'X-1'))
  const since = shift(firstTerms[2].due, 4)
  await move(newHolder, since, 'X-1')
  await invalid(() => pay(2, 100000, firstTerms[2].due, newHolder, 'R-4'))
  await pay(2, 100000, firstTerms[2].due, oldHolder, 'R-4')
  await invalid(() => pay(3, 100000, firstTerms[3].due, oldHolder, 'R-5'))
  await pay(3, 100000, firstTerms[3].due, newHolder, 'R-5')
  const dayReceipts = await dashboard(db, slug, 'office', local, {
    metric: 'verified',
    from: past,
    to: day,
  })
  assert.equal(dayReceipts.total, 5)
  assert(dayReceipts.items.every((p) => p.link === 'bookings/' + first))
  assert.equal(
    (await dashboard(db, slug, 'office', local, { metric: 'verified', from: past, to: past })).total,
    2,
  )
  const after = await file(first)
  assert.equal(after.reference, 'F-01')
  assert.equal(after.holder, newHolder)
  assert.equal(after.paid, 400000)
  assert.equal(after.late, 1000)
  assert.equal(after.balance, 301000)
  // A later transfer preserves both earlier holders. The third holder settles
  // the overdue installment and its flat fee together.
  const lastTransfer = shift(firstTerms[4].due, 2)
  const settlement = shift(firstTerms[4].due, terms.grace + 1)
  await move(third, lastTransfer, 'X-2')
  await pay(4, 101000, settlement, third, 'R-6')
  const settled = await file(first)
  assert.equal(settled.holder, third)
  assert.equal(settled.balance, 200000)
  assert.equal(settled.due, 0)
  assert.equal(settled.nextDue, firstTerms[5].due)
  const history = await detail(first)
  assert.deepEqual(
    history.history.map((h) => [h.holder, h.since]).sort(),
    [
      [oldHolder, past],
      [newHolder, since],
      [third, lastTransfer],
    ].sort(),
  )
  assert.deepEqual(history.payments.map((p) => [p.reference, p.payer, p.amount, p.paidOn]).sort(), [
    ['R-1', oldHolder, 60000, past],
    ['R-2', oldHolder, 40000, past],
    ['R-3', oldHolder, 100000, firstTerms[1].due],
    ['R-4', oldHolder, 100000, firstTerms[2].due],
    ['R-5', newHolder, 100000, firstTerms[3].due],
    ['R-6', third, 101000, settlement],
  ])
  const tampered = structuredClone(firstTerms)
  tampered[1].due = shift(tampered[1].due, 1)
  await invalid(() => post('schedule', { id: first, schedule: tampered }))
  assert.equal((await metric('registered')).total, 0)

  const location = (num) => ({ Block: 'N', Street: '3', Property: 'Plot ' + num })
  const existing = async (num, holder) =>
    plots.post('property', {
      reference: 'PL-' + num,
      kind: 'Plot',
      type: 'Residential',
      size: '10 marla',
      location: location(num),
      holder,
    })
  const { id: wrong } = await existing(101, third)
  const { id: right } = await existing(102, newHolder)
  const manual = { id: second, method: 'Manual', decision: 'MAN-001', allotted: day }
  await invalid(() => post('allot', { ...manual, property: wrong }))
  await invalid(() => post('allot', { ...manual, property: right, method: 'Internal ballot' }))
  await post('allot', { ...manual, property: right })
  const assigned = await file(second)
  assert.equal(assigned.status, 'Allotted')
  assert.equal(assigned.property, right)
  const letter = (await detail(second)).allotment
  assert.equal(letter.method, 'Manual')
  assert(letter.letter)
  assert.equal(letter.plotReference, 'PL-102')
  await invalid(() => post('allot', { ...manual, id: thirdFile, property: right }))
  await invalid(() => post('transfer', { id: second, since: day, holder: third, reference: 'SALE' }))
  assert.equal((await metric('registered')).total, 2)

  const header = ballotColumns(levels)
  const row = (reference, num, fields = {}) => [
    reference,
    'PL-' + num,
    ...levels.map((k) => fields[k] || ''),
  ]
  const batch = { decision: 'EXT-001', allotted: day }
  const preview = async (rows) => (await post('preview', { ...batch, rows })).rows
  const duplicate = await preview([
    header,
    row('F-01', 301, location(301)),
    row('F-03', 301, location(301)),
  ])
  assert(duplicate.every((r) => r.status !== 'Ready'))
  const repeated = await preview([header, row('F-01', 302, location(302)), row('F-01', 303, location(303))])
  assert(repeated.every((r) => r.status !== 'Ready'))
  const rows = [
    header,
    row('F-01', 304, location(304)),
    row('MISSING', 330, location(330)),
    row('F-03', 102),
  ]
  const report = await preview(rows)
  assert.deepEqual(
    report.filter((r) => r.status === 'Ready').map((r) => r.row),
    [2],
  )
  assert(report.slice(1).every((r) => r.message))
  assert.equal((await metric('registered')).total, 2)
  assert.equal((await detail(first)).allotment, null)
  await invalid(() => post('import', { ...batch, rows, confirmed: [2, 3] }))
  assert.equal((await detail(first)).allotment, null)
  const { count } = await post('import', { ...batch, rows, confirmed: [2] })
  assert.equal(count, 1)
  const recorded = await detail(first)
  assert.equal(recorded.allotment.method, 'External ballot')
  assert.equal(recorded.allotment.decision, batch.decision)
  assert.equal(recorded.allotment.allotted, day)
  assert(recorded.allotment.letter && recorded.allotment.letter !== letter.letter)
  assert.deepEqual(recorded.history, history.history)
  assert.deepEqual(recorded.payments, history.payments)
  assert.equal((await file(first)).reference, original.reference)
  const newPlot = (await plots.get()).items.find((x) => x.reference === 'PL-304')
  assert.equal(recorded.allotment.property, newPlot.id)
  assert.equal(newPlot.holder, third)
  assert.equal((await file(first)).property, newPlot.id)
  assert.equal((await file(thirdFile)).status, 'Booked')
  assert(!(await preview(rows)).some((r) => r.status === 'Ready'))
  await invalid(() => post('import', { ...batch, rows, confirmed: [2] }))
  assert.equal((await metric('registered')).total, 3)
  await post('allot', {
    ...manual,
    id: thirdFile,
    decision: 'MAN-002',
    property: null,
    plotReference: 'PL-305',
    location: location(305),
  })
  assert.equal((await detail(thirdFile)).allotment.plotReference, 'PL-305')
  assert.equal((await metric('registered')).total, 4)
  await install(db)
  assert.deepEqual((await detail(first)).allotment, recorded.allotment)
  assert.equal((await get()).files.length, 3)

  // Identifiers and references in a second society cannot be used as local records.
  const other = (q = {}, body = null) => bookings(db, 'foechs', 'office', root, q, body)
  const foreign = await other()
  const outsider = foreign.members.find((x) => x.status === 'active')
  assert(outsider)
  await invalid(() => other({ item: first }))
  await invalid(() => post('book', application('F-99', outsider.id)))
  await invalid(() =>
    other({}, { op: 'book', ...application('F-SCOPE', outsider.id), version: foreign.version }),
  )
  assert(!foreign.files.some((x) => x.id === first))
  assert(!foreign.plans.some((x) => x.id === planId))

  const fo = () => inspect(db, 'foechs', 'office', root)
  const person = (await fo()).employees.find((x) => x.login === 'EMP-002')
  const officeCommand = async (op, fields = {}) =>
    command(db, 'foechs', 'office', root, { op, id: person.id, ...fields, version: (await fo()).version })
  const secret = await officeCommand('reset')
  const staffLogin = () =>
    openSession(db, 'foechs', 'staff', { username: secret.login, password: secret.secret })
  const staff = await staffLogin()
  await denied(() => bookings(db, 'foechs', 'staff', staff))
  await officeCommand('privileges', { roles: person.roles, overrides: { '08:View': true } })
  const reader = await staffLogin()
  const read = (body) => bookings(db, 'foechs', 'staff', reader, {}, body)
  const limited = await read(null)
  for (const action of ['plan', 'create', 'edit', 'approve', 'reject', 'transfer', 'allot', 'pay'])
    assert(!limited.rights[action])
  for (const op of ['plan', 'book', 'pay', 'allot', 'transfer', 'approve', 'reject', 'import']) {
    await denied(() => read({ op, version: limited.version, id: first }))
  }
})

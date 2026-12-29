import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { install } from '../lib/install.mjs'
import { signIn, one } from '../lib/data.mjs'
import { generate, openSession } from '../lib/access/core.mjs'
import { command, inspect } from '../lib/access/service.mjs'
import { mutate } from '../lib/societies.mjs'
import { dashboard } from '../lib/dashboard/service.mjs'
import { mergeLayout } from '../lib/dashboard/report.mjs'
import {
  balances,
  collections,
  compare,
  splitDues,
  progress,
  classify,
  rate,
} from '../lib/dashboard/metrics.mjs'
import { readings } from '../lib/dashboard/seed.mjs'
import { breakdowns } from '../lib/dashboard/options.mjs'
test('Property completion, occupancy and renormalized progress distinguish a zero from an absent reading', () => {
  const values = readings()
  for (const [i, n] of [90, 80, 70, 80, 50, 80, 60, 80, 30].entries()) values[i].manual = n
  assert.equal(progress(values).value, 75)
  values[0].manual = null
  assert.equal(progress(values).value, 70)
  assert(progress(values).incomplete)
  values[0].manual = 0
  assert.equal(progress(values).value, 52.5)
  values[0] = { mode: 'Automatic', weight: 25, planned: 10, complete: 9 }
  assert.equal(progress(values).value, 75)
  assert.equal(progress(readings()).value, null)
  const property = (facts) => classify({ facts: { type: 'Residential', ...facts }, address: 'Block C' })
  const a = property({ certificate: true, confirmed: true, occupied: 1, portions: 3 })
  assert(a.occupied && a.partial && a.complete)
  assert(!property({ type: 'Park', confirmed: true }).buildable)
  assert(!property({ type: 'Public space' }).buildable)
  assert(!property({ type: 'Road' }).buildable)
  assert.equal(rate(480, 1000), 48)
  assert.equal(rate(0, 0), null)
})
test('Cash cutoffs, verified receipts, old arrears and equivalent day comparisons', () => {
  const bills = [
    { id: 1, issued: '2026-11-07', charge: 100000, due: '2026-11-14', facts: {} },
    { id: 2, issued: '2026-10-01', charge: 30000, facts: {} },
  ]
  const receipts = [
    { date: '2026-11-03', bill: 2, amount: 30000, status: 'Verified' },
    { date: '2026-11-09', bill: 1, amount: 80000, status: 'Verified' },
    { date: '2026-11-30', bill: 1, amount: 5000, status: 'Pending' },
    { date: '2026-12-02', bill: 1, amount: 15000, status: 'Verified' },
  ]
  const read = () => collections(bills, receipts, '2026-11-01', '2026-11-30')
  const c = read()
  assert.equal(c.recovery, 80)
  assert.equal(c.relative, 110)
  assert.equal(c.total, 110000)
  assert.equal(c.overdue[0].balance, 20000)
  for (const group of breakdowns) assert.equal(splitDues(c.unpaid, group, 'Block')[0].value, 20000)
  receipts[2].status = 'Verified'
  assert.equal(read().overdue[0].balance, 15000)
  assert.deepEqual(
    compare(receipts, '2026-12-15').map((r) => r.total),
    [15000, 110000],
  )
  assert.equal(compare([], '2026-03-31')[0].points.length, 29)
  const result = balances(
    [
      { kind: 'Opening balance', account: 'Cash', amount: 200, effective: '2026-06-01' },
      { kind: 'Expense', amount: 120, account: 'Cash', effective: '2026-11-12' },
      { kind: 'Expense', account: 'Cash', amount: 10, effective: '2026-12-02' },
    ],
    [],
    '2026-11-01',
    '2026-11-30',
  )
  assert.equal(
    result.cash.reduce((s, r) => s + r.signed, 0),
    80,
  )
  assert.equal(result.surplus, -120)
  assert.deepEqual(
    mergeLayout({ ordering: ['finance', 'alerts', 'workload'], hidden: ['alerts', 'finance'] }, [
      'collections',
      'workload',
      'alerts',
    ]).order,
    ['alerts', 'workload', 'collections'],
  )
})
test('Dashboard uses scoped live records, permissions and personal layouts', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const root = await signIn(db, credentials)
  const get = (q = {}, b = null) => dashboard(db, 'foechs', 'office', root, q, b)
  const initial = await get()
  const current = await inspect(db, 'foechs', 'office', root)
  assert.equal(initial.critical.length, 1)
  assert.equal(initial.sections.properties[0].value, 16)
  assert.equal(initial.sections.accounts.find((x) => x.key === 'owners').value, 9)
  assert.equal(initial.sections.accounts.find((x) => x.key === 'staff').value, 3)
  assert.equal(initial.sections.approvals.length, 11)
  assert(initial.multi)
  const filtered = await get({ block: 'C' })
  const overdue = await get({ block: 'C', metric: 'late' })
  assert.equal(overdue.total, filtered.sections.overdue[0].value)
  assert(overdue.items.every((x) => x.location.includes('Block C')))
  const save = {
    op: 'layout',
    order: initial.layout.order.toReversed(),
    hidden: ['alerts', 'finance'],
    version: initial.layout.version,
  }
  await get({}, save)
  await assert.rejects(
    () => get({}, save),
    (e) => e.status === 409,
  )
  const second = await signIn(db, credentials)
  const phone = await dashboard(db, 'foechs', 'office', second)
  assert.deepEqual(phone.layout.order, save.order)
  assert(phone.layout.hidden.includes('alerts') && phone.critical.length)
  const p = (await get({ metric: 'partial' })).items[0]
  await get(
    {},
    { ...p.facts, op: 'property', id: p.id, version: initial.version, certificate: false, occupied: 3 },
  )
  assert.equal((await get({ metric: 'partial' })).total, 0)
  assert.equal((await get()).sections.properties[1].value, initial.sections.properties[1].value)
  const localPass = generate()
  const rev = (await one(db, "SELECT revision FROM societies WHERE slug='foechs'")).revision
  await mutate(db, root, 'societies/foechs/administrator', {
    revision: rev,
    operation: 'reset',
    password: localPass,
  })
  const local = await signIn(db, { username: 'OfficeAdmin', password: localPass, society: 'foechs' })
  const localRun = (b = null) => dashboard(db, 'foechs', 'office', local, {}, b)
  const localView = await localRun()
  assert.deepEqual(localView.layout.hidden, [])
  const edit = { op: 'readings', ...localView.infrastructure }
  edit.categories[0].weight--
  await assert.rejects(() => localRun(edit), /100%/)
  edit.categories[1].weight++
  await assert.rejects(
    () => get({}, edit),
    (e) => e.status === 403,
  )
  await localRun(edit)
  const worker = current.employees.find((p) => p.login === 'EMP-002')
  const staffCred = await command(db, 'foechs', 'office', root, {
    op: 'reset',
    id: worker.id,
    version: (await get()).version,
  })
  const staffToken = await openSession(db, 'foechs', 'staff', {
    username: staffCred.login,
    password: staffCred.secret,
  })
  const staff = (q = {}, b = null) => dashboard(db, 'foechs', 'staff', staffToken, q, b)
  const self = await staff()
  assert(self.sections.mine && self.sections.workload)
  assert(
    !self.sections.finance &&
      !self.sections.accounts &&
      !self.sections.collections &&
      !self.sections.properties,
  )
  await assert.rejects(() => staff({ metric: 'outstanding' }))
  await assert.rejects(
    () => staff({}, { op: 'entry', kind: 'Expense', version: self.version }),
    (e) => e.status === 403,
  )
  await get(
    {},
    {
      op: 'alert',
      title: 'Office only',
      message: 'For administration',
      critical: true,
      recipients: ['super'],
      version: (await get()).version,
    },
  )
  assert.equal((await staff()).critical.length, 1)
  assert.equal((await get()).critical.length, 2)
  const pwd = generate()
  await mutate(db, root, 'societies', {
    slug: 'south',
    profile: { name: 'South', city: 'Lahore', address: 'Central' },
    username: 'LocalOffice',
    password: pwd,
  })
  const other = await signIn(db, { society: 'south', username: 'LocalOffice', password: pwd })
  const empty = await dashboard(db, 'south', 'office', other)
  assert(!empty.multi && !empty.sample)
  assert.equal(empty.critical.length, 0)
  assert.equal(empty.sections.properties[0].value, 0)
  await assert.rejects(
    () => dashboard(db, 'foechs', 'office', other),
    (e) => e.status === 403,
  )
  await assert.rejects(() => dashboard(db, 'foechs', 'resident', staffToken))
  const receipts = await get({ metric: 'pending' })
  const checkReceipt = receipts.items[0]
  assert(checkReceipt.link.startsWith('requests/'))
  const latest = await get()
  const oldValue = latest.sections.collections[0].value
  const payment = (await inspect(db, 'foechs', 'office', root)).payments.find(
    (p) => p.id === checkReceipt.link.split('/')[1],
  )
  await command(db, 'foechs', 'office', root, {
    version: latest.version,
    op: 'reviewPayment',
    id: payment.id,
    decision: 'Approve',
  })
  const refreshed = await get()
  assert.equal(refreshed.sections.collections[0].value, oldValue + payment.amount)
  const currentBill = (await get({ metric: 'outstanding' })).items.find((x) => x.balance > 10)
  await get(
    {},
    {
      op: 'receipt',
      id: currentBill.id,
      reference: 'Test-transaction',
      channel: 'Bank',
      amount: 10,
      date: refreshed.day,
      version: refreshed.version,
    },
  )
  assert.equal((await get()).sections.collections[0].value, oldValue + payment.amount)
  await get(
    {},
    {
      op: 'recovery',
      id: currentBill.id,
      stage: 'Recovery',
      date: refreshed.day,
      version: (await get()).version,
    },
  )
  assert((await get({ metric: 'recoveryCases' })).items.some((b) => b.id === currentBill.id))
  const stage = await get()
  const oldBank = stage.sections.finance.find((x) => x.key === 'bank').value
  await get(
    {},
    {
      op: 'entry',
      kind: 'Expense',
      account: 'Bank',
      description: 'Service contract',
      date: stage.day,
      amount: 2100,
      version: stage.version,
    },
  )
  assert.equal((await get()).sections.finance.find((x) => x.key === 'bank').value, oldBank - 2100)
  await staff(
    {},
    { op: 'layout', version: self.layout.version, order: self.layout.order, hidden: ['alerts'] },
  )
  const employee = current.employees.find((p) => p.id === worker.id)
  const changeRoles = async (overrides) =>
    command(db, 'foechs', 'office', root, {
      op: 'privileges',
      id: worker.id,
      roles: employee.roles,
      overrides,
      version: (await get()).version,
    })
  const signAgain = async () =>
    openSession(db, 'foechs', 'staff', { username: staffCred.login, password: staffCred.secret })
  await changeRoles({ '21:View': true })
  await assert.rejects(() => staff())
  const extra = await dashboard(db, 'foechs', 'staff', await signAgain())
  assert.deepEqual(extra.layout.order.slice(0, self.layout.order.length), self.layout.order)
  assert(extra.layout.hidden.includes('alerts') && extra.layout.order.includes('collections'))
  await changeRoles({ '21:View': false })
  const removed = await dashboard(db, 'foechs', 'staff', await signAgain())
  assert(!removed.layout.order.includes('collections'))
  const currentRevision = await one(db, "SELECT revision FROM societies WHERE slug='south'")
  await mutate(db, root, 'societies/south/modules', {
    revision: currentRevision.revision,
    code: '04',
    state: 'Disabled',
  })
  await assert.rejects(() => dashboard(db, 'south', 'office', other))
  await install(db)
  assert.equal((await get({ metric: 'registered' })).total, 16)
})

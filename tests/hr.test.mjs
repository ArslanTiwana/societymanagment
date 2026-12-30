import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { localDb } from '../scripts/local-db.mjs'
import { install } from '../lib/install.mjs'
import { signIn, one } from '../lib/data.mjs'
import { mutate } from '../lib/societies.mjs'
import { inspect, command } from '../lib/access/service.mjs'
import { openSession } from '../lib/access/core.mjs'
import { hr } from '../lib/hr/service.mjs'
import { today } from '../lib/org/model.mjs'

test('Module 32 · HR and payroll (D275, D97–D99, D169)', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  await install(db, credentials.password)
  const root = await signIn(db, credentials)
  const slug = 'foechs'
  const act = async (body) => {
    const v = await hr(db, slug, 'office', root, {})
    return hr(db, slug, 'office', root, {}, { version: v.version, ...body })
  }

  await t.test('D97 · disable module 32 without dropping the employee registry', async () => {
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{32}','\"Disabled\"') WHERE slug=$1", [
      slug,
    ])
    await assert.rejects(() => hr(db, slug, 'office', root, {}), (e) => e.status === 403)
    const accounts = await inspect(db, slug, 'office', root)
    assert.ok(accounts.employees.some((p) => p.login === 'EMP-002'))
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{32}','\"Enabled\"') WHERE slug=$1", [
      slug,
    ])
  })

  await t.test('hire creates an employee without issuing a work login', async () => {
    const listed = await act({ op: 'recruit', name: 'Farah Malik', position: 'Clerk' })
    const app = listed.applications.find((a) => a.full_name === 'Farah Malik')
    assert.ok(app)
    const dept =
      listed.departments.find((d) => d.name === 'Accounts & Finance') || listed.departments[0]
    assert.ok(dept)
    const hired = await act({
      op: 'hire',
      id: app.id,
      login: 'EMP-032',
      joinedOn: '2026-04-01',
      department: dept.id,
    })
    const person = hired.people.find((p) => p.login === 'EMP-032')
    assert.equal(person.full_name, 'Farah Malik')
    assert.equal(person.department, dept.name)
    assert.equal(person.department_id, dept.id)
    const row = await one(db, 'SELECT digest,initial FROM access_people WHERE id=$1', [person.id])
    assert.equal(row.digest, null)
    const org = await one(db, 'SELECT state FROM organizations WHERE society=$1', [slug])
    assert.equal(org.state.staff[person.id].primary, dept.id)
    const direct = await act({
      op: 'recruit',
      name: 'Sana Iqbal',
      position: 'Clerk',
      status: 'Hired',
      login: 'EMP-033',
      joinedOn: '2026-04-02',
      department: dept.id,
    })
    assert.equal(direct.applications.find((a) => a.full_name === 'Sana Iqbal')?.status, 'Hired')
    assert.ok(direct.people.some((p) => p.login === 'EMP-033'))
  })

  await t.test('payslip uses integer PKR salaries, overtime, deductions and advance recovery', async () => {
    const person = (await hr(db, slug, 'office', root, {})).people.find((p) => p.login === 'EMP-032')
    await act({
      op: 'component',
      person: person.id,
      kind: 'Salary',
      name: 'Basic',
      amount: 100000,
      effectiveFrom: '2026-01-01',
    })
    await act({
      op: 'component',
      person: person.id,
      kind: 'Allowance',
      name: 'Transport',
      amount: 8000,
      effectiveFrom: '2026-01-01',
    })
    await act({
      op: 'component',
      person: person.id,
      kind: 'Deduction',
      name: 'PF',
      amount: 5000,
      effectiveFrom: '2026-01-01',
    })
    await act({ op: 'overtime', person: person.id, date: '2026-01-10', hours: 4, amount: 2000 })
    await act({ op: 'advance', person: person.id, amount: 15000, date: '2026-01-05', note: 'Test' })
    const slip = await act({
      op: 'payslip',
      person: person.id,
      starts: '2026-01-01',
      ends: '2026-01-31',
      recover: 4000,
    })
    const row = slip.payslips.find((s) => s.person === person.id)
    assert.equal(row.gross_pkr, 108000)
    assert.equal(row.deductions_pkr, 5000)
    assert.equal(row.overtime_pkr, 2000)
    assert.equal(row.advances_pkr, 4000)
    assert.equal(row.net_pkr, 101000)
    await assert.rejects(
      () =>
        act({
          op: 'payslip',
          person: person.id,
          starts: '2026-01-01',
          ends: '2026-01-31',
          recover: 0,
        }),
      (e) => e.status === 409,
    )
  })

  await t.test('D169 · attendance does not return an acting HOD', async () => {
    const accounts = await inspect(db, slug, 'office', root)
    const d = accounts.org.teams.find((t) => t.head && t.state === 'Active')
    assert.ok(d)
    const cover = accounts.employees.find((p) => p.id !== d.head && p.status !== 'ended')
    assert.ok(cover)
    await command(db, slug, 'office', root, {
      op: 'orgCover',
      department: d.id,
      id: cover.id,
      start: today(),
      end: today(),
      version: accounts.version,
    })
    await act({ op: 'attend', person: d.head, date: '2026-02-02', status: 'Present', hours: 8 })
    const after = await inspect(db, slug, 'office', root)
    const team = after.org.teams.find((t) => t.id === d.id)
    assert.ok(team.cover)
    assert.equal(team.cover.id, cover.id)
  })

  await t.test('remove is society-scoped; a second society cannot see FOECHS HR rows', async () => {
    const listed = await hr(db, slug, 'office', root, {})
    const app = listed.applications.find((a) => a.full_name === 'Nadia Hussain')
    assert.ok(app)
    await act({ op: 'remove', kind: 'application', id: app.id })
    assert.equal(
      (await hr(db, slug, 'office', root, {})).applications.some((a) => a.id === app.id),
      false,
    )
    await mutate(db, root, 'societies', {
      slug: 'east-hr',
      profile: { name: 'East HR', city: 'Lahore', address: 'Office' },
      username: 'EastHrOffice',
      password: randomBytes(20).toString('base64url'),
    })
    const east = await hr(db, 'east-hr', 'office', root, {})
    assert.equal(
      east.people.some((p) => p.login === 'EMP-002'),
      false,
    )
    assert.equal(
      east.payslips.some((s) => s.net_pkr === 101000),
      false,
    )
  })

  await t.test('staff My account is own HR file; they cannot see other employees', async () => {
    const accounts = await inspect(db, slug, 'office', root)
    const employee = accounts.employees.find((p) => p.login === 'EMP-002')
    const admin = accounts.employees.find((p) => p.login === 'EMP-001')
    const other = (await hr(db, slug, 'office', root, {})).people.find((p) => p.login === 'EMP-032')
    assert.ok(employee && admin && other)
    const empCred = await command(db, slug, 'office', root, {
      op: 'reset',
      id: employee.id,
      version: accounts.version,
    })
    const staff = await openSession(db, slug, 'staff', { username: empCred.login, password: empCred.secret })
    const self = await hr(db, slug, 'staff', staff, {})
    assert.equal(self.rights.self, true)
    assert.ok(self.people.length && self.people.every((p) => p.id === employee.id))
    assert.equal(self.applications.length, 0)
    await assert.rejects(
      () =>
        hr(db, slug, 'staff', staff, {}, {
          op: 'attend',
          version: self.version,
          person: other.id,
          date: '2026-05-01',
          status: 'Present',
          hours: 8,
        }),
      (e) => e.status === 403,
    )
    await hr(db, slug, 'staff', staff, {}, {
      op: 'attend',
      version: self.version,
      person: employee.id,
    })
    const afterAttend = await hr(db, slug, 'staff', staff, {})
    const punched = afterAttend.attendance.find((a) => a.person === employee.id)
    assert.equal(punched.status, 'Present')
    assert.equal(punched.work_date, today())
    assert.ok(punched.marked_at)
    await hr(db, slug, 'staff', staff, {}, {
      op: 'leave',
      version: afterAttend.version,
      person: employee.id,
      kind: 'Annual',
      starts: '2026-06-01',
      ends: '2026-06-02',
      days: 2,
      note: 'Family',
    })
    const afterLeave = await hr(db, slug, 'staff', staff, {})
    await hr(db, slug, 'staff', staff, {}, {
      op: 'request',
      version: afterLeave.version,
      person: employee.id,
      kind: 'Payslip',
      note: 'May 2026',
    })
    const blocked = await hr(db, slug, 'staff', staff, {})
    await assert.rejects(
      () =>
        hr(db, slug, 'staff', staff, {}, {
          op: 'recruit',
          version: blocked.version,
          name: 'Should fail',
          position: 'Clerk',
        }),
      (e) => e.status === 403,
    )
    const officeView = await hr(db, slug, 'office', root, {})
    assert.ok(
      officeView.leave.some((l) => l.person === employee.id && l.status === 'Requested' && l.kind === 'Annual'),
    )
    assert.ok(
      officeView.requests.some((r) => r.person === employee.id && r.kind === 'Payslip' && r.status === 'Requested'),
    )
    const pending = officeView.requests.find((r) => r.person === employee.id && r.kind === 'Payslip')
    await act({ op: 'requestDecide', id: pending.id, status: 'Approved' })
    const adminCred = await command(db, slug, 'office', root, {
      op: 'reset',
      id: admin.id,
      version: (await inspect(db, slug, 'office', root)).version,
    })
    const adminStaff = await openSession(db, slug, 'staff', {
      username: adminCred.login,
      password: adminCred.secret,
    })
    const adminSelf = await hr(db, slug, 'staff', adminStaff, {})
    assert.equal(adminSelf.rights.self, true)
    assert.ok(adminSelf.people.length && adminSelf.people.every((p) => p.id === admin.id))
    assert.equal(adminSelf.applications.length, 0)
    await assert.rejects(
      () =>
        hr(db, slug, 'staff', adminStaff, {}, {
          op: 'attend',
          version: adminSelf.version,
          person: employee.id,
          date: '2026-05-02',
          status: 'Present',
          hours: 8,
        }),
      (e) => e.status === 403,
    )
    await hr(db, slug, 'staff', adminStaff, {}, {
      op: 'attend',
      version: adminSelf.version,
      person: admin.id,
      date: '2026-05-02',
      status: 'Present',
      hours: 8,
    })
  })

  await t.test('stale version returns 409', async () => {
    await assert.rejects(
      () =>
        hr(db, slug, 'office', root, {}, {
          op: 'recruit',
          version: 0,
          name: 'Stale',
          position: 'Clerk',
        }),
      (e) => e.status === 409,
    )
  })
})

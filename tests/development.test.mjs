import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { localDb } from '../scripts/local-db.mjs'
import { install } from '../lib/install.mjs'
import { signIn, one } from '../lib/data.mjs'
import { mutate } from '../lib/societies.mjs'
import { inspect, command } from '../lib/access/service.mjs'
import { openSession } from '../lib/access/core.mjs'
import { procurement } from '../lib/procurement/service.mjs'
import { projects } from '../lib/projects/service.mjs'
import { fleet } from '../lib/fleet/service.mjs'
import { sanitation } from '../lib/operations/sanitation.mjs'

const denied = (fn) => assert.rejects(fn, (e) => e.status === 403)

test('Modules 33–35 · procurement, projects and fleet (D276–D278)', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  await install(db, credentials.password)
  const root = await signIn(db, credentials)
  const slug = 'foechs'
  const act = (fn) => async (body) => {
    const v = await fn(db, slug, 'office', root, {})
    return fn(db, slug, 'office', root, {}, { version: v.version, ...body })
  }
  const buy = act(procurement)
  const build = act(projects)
  const drive = act(fleet)

  await t.test('33 · vendor, PO without tender, inventory, approval queue', async () => {
    await buy({ op: 'vendor', name: 'Test pipe mill', contact: '051-9' })
    let v = await procurement(db, slug, 'office', root, {})
    const vendor = v.vendors.find((x) => x.name === 'Test pipe mill')
    assert.ok(vendor)
    v = await buy({ op: 'order', vendorId: vendor.id, title: 'Valve set', amount: 12000 })
    const draft = v.orders.find((o) => o.title === 'Valve set')
    assert.equal(draft.status, 'Draft')
    v = await buy({ op: 'submit', id: draft.id })
    const submitted = v.orders.find((o) => o.id === draft.id)
    assert.equal(submitted.status, 'Submitted')
    assert.ok(submitted.work_id)
    const queued = await one(
      db,
      'SELECT module,resolved_at FROM work_items WHERE id=$1',
      [submitted.work_id],
    )
    assert.equal(queued.module, '33')
    assert.equal(queued.resolved_at, null)
    v = await buy({ op: 'decide', id: draft.id, status: 'Approved' })
    assert.equal(v.orders.find((o) => o.id === draft.id).status, 'Approved')
    const closed = await one(db, 'SELECT resolved_at,resolution FROM work_items WHERE id=$1', [
      submitted.work_id,
    ])
    assert.ok(closed.resolved_at)
    assert.equal(closed.resolution, 'Approved')
    v = await buy({ op: 'stock', name: 'Gate valve', unit: 'pcs' })
    const item = v.stock.find((s) => s.name === 'Gate valve')
    v = await buy({ op: 'move', itemId: item.id, direction: 'In', quantity: 10, poId: draft.id })
    assert.equal(v.stock.find((s) => s.id === item.id).quantity, 10)
    v = await buy({ op: 'move', itemId: item.id, direction: 'Out', quantity: 3 })
    assert.equal(v.stock.find((s) => s.id === item.id).quantity, 7)
    await assert.rejects(
      () => buy({ op: 'move', itemId: item.id, direction: 'Out', quantity: 20 }),
      (e) => e.status === 409,
    )
  })

  await t.test('34 · project bill retention and certificate does not complete houses', async () => {
    await build({ op: 'project', name: 'Test road overlay', budget: 400000 })
    let v = await projects(db, slug, 'office', root, {})
    const project = v.projects.find((p) => p.name === 'Test road overlay')
    await build({ op: 'contractor', projectId: project.id, name: 'Test civil works' })
    v = await projects(db, slug, 'office', root, {})
    const contractor = v.contractors.find((c) => c.project_id === project.id)
    await build({
      op: 'boq',
      projectId: project.id,
      description: 'Wearing course',
      qty: 50,
      rate: 1500,
    })
    v = await projects(db, slug, 'office', root, {})
    const line = v.boq.find((b) => b.project_id === project.id && b.description === 'Wearing course')
    assert.equal(line.amount_pkr, 75000)
    await build({
      op: 'bill',
      projectId: project.id,
      contractorId: contractor.id,
      amount: 100000,
      retention: 5000,
      date: '2026-04-01',
    })
    v = await projects(db, slug, 'office', root, {})
    const bill = v.bills.find((b) => b.project_id === project.id && b.amount_pkr === 100000)
    assert.equal(bill.retention_pkr, 5000)
    assert.equal(bill.payable_pkr, 95000)
    const houses = await one(
      db,
      `SELECT count(*)::int AS c FROM access_properties WHERE society=$1 AND retired_at IS NULL`,
      [slug],
    )
    await build({ op: 'certificate', projectId: project.id, date: '2026-04-20', note: 'Road overlay' })
    const after = await one(
      db,
      `SELECT count(*)::int AS c FROM access_properties WHERE society=$1 AND retired_at IS NULL`,
      [slug],
    )
    assert.equal(after.c, houses.c)
    v = await projects(db, slug, 'office', root, {})
    assert.ok(v.certificates.some((c) => c.project_id === project.id))
  })

  await t.test('35 · fleet assignment keeps fuel history and stays off resident plates', async () => {
    await drive({ op: 'unit', kind: 'Vehicle', name: 'Test tanker', registration: 'ICT-WAT-009' })
    let v = await fleet(db, slug, 'office', root, {})
    const unit = v.units.find((u) => u.name === 'Test tanker')
    await drive({ op: 'fuel', unitId: unit.id, date: '2026-04-02', litres: 40, amount: 18000 })
    await drive({ op: 'service', unitId: unit.id, date: '2026-04-03', note: 'Filter', amount: 4000 })
    const routes = await sanitation(db, slug, 'office', root, {})
    const route = routes.routes[0]
    assert.ok(route)
    await drive({
      op: 'assign',
      unitId: unit.id,
      crew: 'Sanitation crew A',
      routeId: route.id,
      starts: '2026-04-04',
    })
    v = await fleet(db, slug, 'office', root, {})
    assert.ok(v.assignments.some((a) => a.unit_id === unit.id && a.crew === 'Sanitation crew A'))
    assert.equal(v.fuel.filter((f) => f.unit_id === unit.id).length, 1)
    const afterRoute = await sanitation(db, slug, 'office', root, {})
    assert.equal(afterRoute.routes.find((r) => r.id === route.id).vehicle, 'Test tanker')
    await drive({
      op: 'assign',
      unitId: unit.id,
      crew: 'Water crew',
      starts: '2026-04-10',
    })
    v = await fleet(db, slug, 'office', root, {})
    assert.equal(v.fuel.filter((f) => f.unit_id === unit.id).length, 1)
    const plates = await one(
      db,
      `SELECT 1 FROM service_cases WHERE society=$1 AND module='15' AND data->>'plate'=$2`,
      [slug, 'ICT-WAT-009'],
    )
    assert.equal(plates, null)
  })

  await t.test('permission, module and tenant isolation', async () => {
    const accounts = await inspect(db, slug, 'office', root)
    const emp = accounts.employees.find((p) => p.login === 'EMP-002')
    const cred = await command(db, slug, 'office', root, {
      op: 'reset',
      id: emp.id,
      version: accounts.version,
    })
    const staff = await openSession(db, slug, 'staff', { username: cred.login, password: cred.secret })
    await denied(() => procurement(db, slug, 'staff', staff, {}))
    await denied(() => projects(db, slug, 'staff', staff, {}))
    await denied(() => fleet(db, slug, 'staff', staff, {}))
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{33}','\"Disabled\"') WHERE slug=$1", [
      slug,
    ])
    await denied(() => procurement(db, slug, 'office', root, {}))
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{33}','\"Enabled\"') WHERE slug=$1", [
      slug,
    ])
    await mutate(db, root, 'societies', {
      slug: 'east-ops',
      profile: { name: 'East Ops', city: 'Lahore', address: 'Office' },
      username: 'EastOpsOffice',
      password: randomBytes(20).toString('base64url'),
    })
    const east = await procurement(db, 'east-ops', 'office', root, {})
    assert.equal(
      east.vendors.some((v) => v.name === 'Test pipe mill'),
      false,
    )
    await assert.rejects(
      () =>
        procurement(db, slug, 'office', root, {}, {
          op: 'vendor',
          version: 0,
          name: 'Stale vendor',
        }),
      (e) => e.status === 409,
    )
  })
})

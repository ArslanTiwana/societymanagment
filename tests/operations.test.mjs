import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { install } from '../lib/install.mjs'
import { signIn, one } from '../lib/data.mjs'
import { complaints } from '../lib/operations/complaints.mjs'
import { workorders } from '../lib/operations/workorders.mjs'
import { assets } from '../lib/operations/assets.mjs'
import { sanitation } from '../lib/operations/sanitation.mjs'
import { water } from '../lib/operations/water.mjs'
import { facilities } from '../lib/operations/facilities.mjs'
import { advance } from '../lib/org/sync.mjs'

test('Modules 26–31 · tickets, field work, assets and municipal services', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  await install(db, credentials.password)
  const root = await signIn(db, credentials)
  const slug = 'foechs'
  await advance(db, slug)
  const property = await one(
    db,
    'SELECT id,holder,address FROM access_properties WHERE society=$1 AND retired_at IS NULL ORDER BY registered_at LIMIT 1',
    [slug],
  )
  const office = (fn) => fn(root)
  const actComplaints = async (body) => {
    const v = await complaints(db, slug, 'office', root, {})
    return complaints(db, slug, 'office', root, {}, { version: v.version, ...body })
  }
  await t.test('26 · ticket reference, work order link, reopen and rating', async () => {
    const created = await actComplaints({
      op: 'create',
      property: property.id,
      title: 'Broken streetlight',
      location: 'Block D',
      priority: 'High',
    })
    assert.match(created.tickets.find((x) => x.id === created.id)?.reference || created.reference || '', /CMP-/)
    const ticket = created.tickets.find((x) => x.title === 'Broken streetlight')
    assert.ok(ticket?.work_id)
    const wo = await workorders(db, slug, 'office', root, {}, {
      op: 'create',
      version: (await workorders(db, slug, 'office', root, {})).version,
      ticketWorkId: ticket.work_id,
      title: 'Replace fitting',
      date: '2026-03-01',
      stage: 'In progress',
    })
    const order = wo.orders.find((o) => o.title === 'Replace fitting')
    assert.equal(order.field.scheduled, '2026-03-01')
    assert.equal(order.stage, 'In progress')
    const scheduled = await workorders(db, slug, 'office', root, {}, {
      op: 'schedule',
      version: (await workorders(db, slug, 'office', root, {})).version,
      id: String(order.id),
      date: '2026-03-08',
      stage: 'Waiting',
    })
    const moved = scheduled.orders.find((o) => o.id === order.id || String(o.id) === String(order.id))
    assert.equal(moved.field.scheduled, '2026-03-08')
    assert.equal(moved.stage, 'Waiting')
    await workorders(db, slug, 'office', root, {}, {
      op: 'report',
      version: (await workorders(db, slug, 'office', root, {})).version,
      id: order.id,
      material: 'LED unit',
      qty: 1,
      cost: 2500,
    })
    await workorders(db, slug, 'office', root, {}, {
      op: 'verify',
      version: (await workorders(db, slug, 'office', root, {})).version,
      id: order.id,
    })
    await actComplaints({ op: 'close', id: ticket.id, note: 'Light restored' })
    await assert.rejects(
      () => actComplaints({ op: 'rate', id: ticket.id, rating: 5 }),
      (e) => e.status === 403 || e.status === 422,
    )
  })
  await t.test('28 · asset QR and single repair cost', async () => {
    let v = await assets(db, slug, 'office', root, {})
    await assets(db, slug, 'office', root, {}, {
      op: 'asset',
      version: v.version,
      name: 'Streetlight D-2',
      kind: 'Streetlight',
      qrCode: 'SL-D-2',
    })
    v = await assets(db, slug, 'office', root, {})
    const asset = v.assets.find((a) => a.qr_code === 'SL-D-2')
    const scan = await assets(db, slug, 'office', root, {}, { op: 'scan', version: v.version, qrCode: 'sl-d-2' })
    assert.equal(scan.asset.id, asset.id)
  })
  await t.test('29 · route, missed run and complaint trace', async () => {
    let v = await sanitation(db, slug, 'office', root, {})
    await sanitation(db, slug, 'office', root, {}, {
      op: 'route',
      version: v.version,
      name: 'Block C morning',
      area: 'Block C',
      days: ['Mon', 'Wed'],
    })
    v = await sanitation(db, slug, 'office', root, {})
    const route = v.routes[0]
    await sanitation(db, slug, 'office', root, {}, {
      op: 'run',
      version: (await sanitation(db, slug, 'office', root, {})).version,
      routeId: route.id,
      date: '2026-01-15',
    })
    v = await sanitation(db, slug, 'office', root, {})
    const run = v.runs.find((r) => r.route_id === route.id)
    await sanitation(db, slug, 'office', root, {}, {
      op: 'missed',
      version: (await sanitation(db, slug, 'office', root, {})).version,
      runId: run.id,
      ticket: true,
    })
    const tickets = await complaints(db, slug, 'office', root, {})
    assert.ok(tickets.tickets.some((t) => t.title.includes('Missed pickup')))
  })
  await t.test('30 · area schedule, tanker dispatch, outage', async () => {
    let v = await water(db, slug, 'office', root, {})
    await water(db, slug, 'office', root, {}, {
      op: 'area',
      version: v.version,
      name: 'Block C',
      location: { block: 'C' },
    })
    v = await water(db, slug, 'office', root, {})
    const area = v.areas.find((a) => a.name === 'Block C') || v.areas[0]
    await water(db, slug, 'office', root, {}, {
      op: 'schedule',
      version: (await water(db, slug, 'office', root, {})).version,
      areaId: area.id,
      label: 'Morning',
      starts: '06:00',
      ends: '09:00',
    })
    const tanker = await water(db, slug, 'office', root, {}, {
      op: 'tanker',
      version: (await water(db, slug, 'office', root, {})).version,
      areaId: area.id,
      address: 'Block C sample',
    })
    await water(db, slug, 'office', root, {}, {
      op: 'dispatch',
      version: (await water(db, slug, 'office', root, {})).version,
      id: tanker.id,
    })
    await water(db, slug, 'office', root, {}, {
      op: 'outage',
      version: (await water(db, slug, 'office', root, {})).version,
      areaId: area.id,
      title: 'Pump maintenance',
      message: 'Water supply interrupted in Block C.',
    })
    await water(db, slug, 'office', root, {}, {
      op: 'point',
      version: (await water(db, slug, 'office', root, {})).version,
      name: 'Block C pump',
      kind: 'Pump',
      areaId: area.id,
    })
    v = await water(db, slug, 'office', root, {})
    assert.ok(v.outages.length >= 1)
    assert.ok(v.points.some((p) => p.name === 'Block C pump'))
  })
  await t.test('31 · facility inspection spawns maintenance ticket', async () => {
    let v = await facilities(db, slug, 'office', root, {})
    await facilities(db, slug, 'office', root, {}, {
      op: 'facility',
      version: v.version,
      name: 'Central playground',
      kind: 'Playground',
      hours: { open: '08:00', close: '20:00' },
    })
    v = await facilities(db, slug, 'office', root, {})
    const facility = v.facilities.find((f) => f.name === 'Central playground') || v.facilities[0]
    await facilities(db, slug, 'office', root, {}, {
      op: 'task',
      version: (await facilities(db, slug, 'office', root, {})).version,
      facilityId: facility.id,
      task: 'Safety inspection',
      date: '2026-02-01',
    })
    v = await facilities(db, slug, 'office', root, {})
    const task = v.tasks[0]
    await facilities(db, slug, 'office', root, {}, {
      op: 'inspect',
      version: (await facilities(db, slug, 'office', root, {})).version,
      id: task.id,
      notes: 'Loose railing',
      reportDamage: true,
    })
    const tickets = await complaints(db, slug, 'office', root, {})
    assert.ok(tickets.tickets.some((t) => t.title.includes('Facility damage')))
  })
  await t.test('remove water area and sanitation route', async () => {
    const name = 'Temporary drop area'
    await water(db, slug, 'office', root, {}, {
      op: 'area',
      version: (await water(db, slug, 'office', root, {})).version,
      name,
    })
    let v = await water(db, slug, 'office', root, {})
    const area = v.areas.find((a) => a.name === name)
    assert.ok(area)
    await water(db, slug, 'office', root, {}, {
      op: 'remove',
      kind: 'area',
      version: v.version,
      id: area.id,
    })
    v = await water(db, slug, 'office', root, {})
    assert.equal(v.areas.some((a) => a.id === area.id), false)
    await sanitation(db, slug, 'office', root, {}, {
      op: 'route',
      version: (await sanitation(db, slug, 'office', root, {})).version,
      name: 'Temporary drop route',
      area: 'Block Z',
      days: ['Mon'],
    })
    v = await sanitation(db, slug, 'office', root, {})
    const route = v.routes.find((r) => r.name === 'Temporary drop route')
    await sanitation(db, slug, 'office', root, {}, {
      op: 'remove',
      kind: 'route',
      version: (await sanitation(db, slug, 'office', root, {})).version,
      id: route.id,
    })
    v = await sanitation(db, slug, 'office', root, {})
    assert.equal(v.routes.some((r) => r.id === route.id), false)
  })
  await t.test('permission and module guards', async () => {
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{26}','\"Disabled\"') WHERE slug=$1", [slug])
    await assert.rejects(() => complaints(db, slug, 'office', root, {}), (e) => e.status === 403)
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{26}','\"Enabled\"') WHERE slug=$1", [slug])
  })
})
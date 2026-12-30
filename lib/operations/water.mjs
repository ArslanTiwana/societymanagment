import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { ticketRef, rights, guardModule } from './shared.mjs'
import { refreshOrg } from '../org/service.mjs'

const CODE = '30'

async function workspace(ctx) {
  const { db, slug } = ctx
  const areas = await rows(db, 'SELECT * FROM water_areas WHERE society=$1 ORDER BY name', slug)
  const schedules = await rows(
    db,
    `SELECT s.*,a.name AS area_name FROM water_schedules s JOIN water_areas a ON a.id=s.area_id
     WHERE s.society=$1 ORDER BY a.name,s.starts`,
    slug,
  )
  const points = await rows(
    db,
    `SELECT p.*,a.name AS area_name FROM water_points p LEFT JOIN water_areas a ON a.id=p.area_id
     WHERE p.society=$1 ORDER BY p.name`,
    slug,
  )
  const tankers = await rows(
    db,
    'SELECT * FROM tanker_requests WHERE society=$1 ORDER BY created_at DESC LIMIT 40',
    slug,
  )
  const outages = await rows(
    db,
    `SELECT o.*,a.name AS area_name FROM water_outages o JOIN water_areas a ON a.id=o.area_id
     WHERE o.society=$1 AND o.active ORDER BY o.created_at DESC`,
    slug,
  )
  return { version: ctx.settings.version, rights: ctx.rights, areas, schedules, points, tankers, outages }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  if (b.op === 'area') {
    deny(ctx.rights.create)
    if (b.id) {
      deny(ctx.rights.edit)
      const row = await one(db, 'SELECT * FROM water_areas WHERE society=$1 AND id=$2 FOR UPDATE', [
        slug,
        key(b.id),
      ])
      check(row && row.version === b.itemVersion, 'Area changed. Refresh.', 409)
      await db.query(
        'UPDATE water_areas SET name=$3,location=$4,version=version+1 WHERE society=$1 AND id=$2',
        [slug, row.id, line(b.name ?? row.name, 'Area name', 120), b.location ?? row.location],
      )
      return
    }
    await db.query(
      'INSERT INTO water_areas(society,name,location) VALUES($1,$2,$3)',
      [slug, line(b.name, 'Area name', 120), b.location || {}],
    )
    return
  }
  if (b.op === 'point') {
    deny(ctx.rights.create)
    const kinds = ['Tube well', 'Pump', 'Tank']
    check(kinds.includes(b.kind), 'Choose Tube well, Pump or Tank.')
    const area = b.areaId
      ? await one(db, 'SELECT id FROM water_areas WHERE society=$1 AND id=$2', [slug, key(b.areaId)])
      : null
    if (b.areaId) check(area, 'Area not found.', 404)
    await db.query(
      `INSERT INTO water_points(society,area_id,name,kind,asset_id) VALUES($1,$2,$3,$4,$5)`,
      [
        slug,
        area?.id || null,
        line(b.name, 'Name', 120),
        b.kind,
        b.assetId ? key(b.assetId) : null,
      ],
    )
    return
  }
  if (b.op === 'schedule') {
    deny(ctx.rights.edit)
    const area = await one(db, 'SELECT id FROM water_areas WHERE society=$1 AND id=$2', [
      slug,
      key(b.areaId),
    ])
    check(area, 'Area not found.', 404)
    await db.query(
      `INSERT INTO water_schedules(society,area_id,window_label,starts,ends) VALUES($1,$2,$3,$4,$5)`,
      [
        slug,
        area.id,
        line(b.label, 'Window', 80),
        b.starts,
        b.ends,
      ],
    )
    return
  }
  if (b.op === 'tanker') {
    deny(ctx.surface === 'resident' || ctx.rights.create)
    const area = b.areaId
      ? await one(db, 'SELECT id FROM water_areas WHERE society=$1 AND id=$2', [slug, key(b.areaId)])
      : null
    let property = null
    let address = line(b.address || 'Office request', 'Address', 160)
    if (ctx.surface === 'resident') {
      property = await ctx.property(b.property)
      address = property.address
    }
    const row = await one(
      db,
      `INSERT INTO tanker_requests(society,area_id,property,address,status,actor)
       VALUES($1,$2,$3,$4,'Requested',$5) RETURNING id`,
      [slug, area?.id || null, property?.id || null, address, actor.login],
    )
    return { id: row.id }
  }
  if (b.op === 'dispatch') {
    deny(ctx.rights.edit)
    const req = await one(
      db,
      "SELECT * FROM tanker_requests WHERE society=$1 AND id=$2 AND status='Requested' FOR UPDATE",
      [slug, key(b.id)],
    )
    check(req, 'Tanker request not available.', 409)
    await db.query(
      "UPDATE tanker_requests SET status='Dispatched',dispatched_at=now() WHERE id=$1",
      [req.id],
    )
    return
  }
  if (b.op === 'outage') {
    deny(ctx.rights.edit)
    const area = await one(db, 'SELECT id FROM water_areas WHERE society=$1 AND id=$2', [
      slug,
      key(b.areaId),
    ])
    check(area, 'Area not found.', 404)
    const title = line(b.title, 'Outage title', 120)
    const message = line(b.message, 'Message', 500)
    const notice =
      ctx.society.modules['38'] === 'Enabled'
        ? await one(
            db,
            `INSERT INTO dashboard_notices(society,title,message,module,critical,actor) VALUES($1,$2,$3,'30',true,$4) RETURNING id`,
            [slug, title, message, actor.login],
          )
        : null
    await db.query(
      `INSERT INTO water_outages(society,area_id,title,message,water_point_id,notice_id,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        slug,
        area.id,
        title,
        message,
        b.pointId ? key(b.pointId) : null,
        notice?.id || null,
        actor.login,
      ],
    )
    if (notice) {
      const { deliver } = await import('../notify/deliver.mjs')
      await deliver(db, slug, {
        office: true,
        residents: true,
        title,
        body: message,
        href: '#water',
        source: '30',
      })
    }
    if (ctx.society.modules['26'] === 'Enabled' && b.leakTicket) {
      const prop = await one(
        db,
        'SELECT id,holder FROM access_properties WHERE society=$1 AND retired_at IS NULL ORDER BY registered_at LIMIT 1',
        [slug],
      )
      check(prop, 'Add a property before logging leak tickets.')
      const reference = await ticketRef(db, slug)
      const details = {
        priority: 'Urgent',
        source: { module: CODE, areaId: area.id },
        updates: [{ at: new Date().toISOString(), actor: actor.login, text: 'Linked water outage' }],
      }
      await db.query(
        `INSERT INTO resident_records(society,property,person,kind,title,status,reference,details)
         VALUES($1,$2,$3,'Complaint',$4,'Open',$5,$6)`,
        [slug, prop.id, prop.holder, title, reference, details],
      )
      await refreshOrg(ctx, b)
    }
    return
  }
  if (b.op === 'closeOutage') {
    deny(ctx.rights.edit)
    await db.query(
      'UPDATE water_outages SET active=false,closed_at=now() WHERE society=$1 AND id=$2',
      [slug, key(b.id)],
    )
    return
  }
  if (b.op === 'remove') {
    deny(ctx.rights.delete)
    const kind = b.kind
    if (kind === 'area') {
      const row = await one(db, 'SELECT * FROM water_areas WHERE society=$1 AND id=$2 FOR UPDATE', [
        slug,
        key(b.id),
      ])
      check(row, 'Area not found.', 404)
      await db.query('DELETE FROM water_schedules WHERE society=$1 AND area_id=$2', [slug, row.id])
      await db.query('DELETE FROM water_outages WHERE society=$1 AND area_id=$2', [slug, row.id])
      await db.query('UPDATE water_points SET area_id=NULL WHERE society=$1 AND area_id=$2', [slug, row.id])
      await db.query('UPDATE tanker_requests SET area_id=NULL WHERE society=$1 AND area_id=$2', [slug, row.id])
      await db.query('DELETE FROM water_areas WHERE society=$1 AND id=$2', [slug, row.id])
      return
    }
    if (kind === 'point') {
      const row = await one(db, 'SELECT * FROM water_points WHERE society=$1 AND id=$2', [slug, key(b.id)])
      check(row, 'Water point not found.', 404)
      await db.query('UPDATE water_outages SET water_point_id=NULL WHERE water_point_id=$1', [row.id])
      await db.query('DELETE FROM water_points WHERE society=$1 AND id=$2', [slug, row.id])
      return
    }
    if (kind === 'schedule') {
      const n = await db.query('DELETE FROM water_schedules WHERE society=$1 AND id=$2', [slug, key(b.id)])
      check(n.rowCount, 'Schedule not found.', 404)
      return
    }
    if (kind === 'tanker') {
      const n = await db.query('DELETE FROM tanker_requests WHERE society=$1 AND id=$2', [slug, key(b.id)])
      check(n.rowCount, 'Tanker request not found.', 404)
      return
    }
    if (kind === 'outage') {
      const n = await db.query('DELETE FROM water_outages WHERE society=$1 AND id=$2', [slug, key(b.id)])
      check(n.rowCount, 'Outage not found.', 404)
      return
    }
    check(false, 'Unknown record type.', 400)
  }
  check(false, 'Unknown operation.', 400)
}

export async function water(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff', 'resident'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const ctx = await context(db, slug, surface, token, !!b)
    guardModule(ctx, CODE)
    ctx.rights = rights(ctx, CODE)
    if (!b) return workspace(ctx)
    check(ctx.settings.version === b.version, 'Records changed. Refresh and try again.', 409)
    const result = await mutate(ctx, b)
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    await db.query('UPDATE societies SET revision=revision+1 WHERE slug=$1', [slug])
    return { ...(await workspace(ctx)), ...result }
  })
}
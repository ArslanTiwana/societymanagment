import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { rights, guardModule } from './shared.mjs'

const CODE = '28'

async function workspace(ctx) {
  const assets = await rows(
    ctx.db,
    `SELECT a.*,COALESCE(SUM(r.cost_pkr),0)::int AS repair_cost
     FROM infrastructure_assets a
     LEFT JOIN asset_repairs r ON r.asset_id=a.id
     WHERE a.society=$1 AND a.disposed_at IS NULL
     GROUP BY a.id ORDER BY a.name`,
    ctx.slug,
  )
  const repairs = await rows(
    ctx.db,
    `SELECT r.*,a.name AS asset_name,w.title AS work_title
     FROM asset_repairs r
     JOIN infrastructure_assets a ON a.id=r.asset_id
     JOIN work_items w ON w.id=r.work_item_id
     WHERE r.society=$1 ORDER BY r.repaired_at DESC LIMIT 100`,
    ctx.slug,
  )
  return { version: ctx.settings.version, rights: ctx.rights, assets, repairs }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  if (b.op === 'asset') {
    deny(ctx.rights.create)
    if (b.id) {
      deny(ctx.rights.edit)
      const row = await one(
        db,
        'SELECT * FROM infrastructure_assets WHERE society=$1 AND id=$2 AND disposed_at IS NULL FOR UPDATE',
        [slug, key(b.id)],
      )
      check(row, 'Asset not found.', 404)
      check(row.version === b.itemVersion, 'Asset changed. Refresh.', 409)
      const next = {
        name: line(b.name ?? row.name, 'Name', 120),
        kind: line(b.kind ?? row.kind, 'Kind', 80),
        map_ref: b.mapRef != null ? line(b.mapRef, 'Map reference', 120) : row.map_ref,
        location: b.location ?? row.location,
        purchase: b.purchase ?? row.purchase,
        warranty_ends: b.warrantyEnds ?? row.warranty_ends,
        maintenance_schedule: b.maintenanceSchedule ?? row.maintenance_schedule,
      }
      await db.query(
        `UPDATE infrastructure_assets SET name=$3,kind=$4,map_ref=$5,location=$6,purchase=$7,warranty_ends=$8,maintenance_schedule=$9,version=version+1
         WHERE society=$1 AND id=$2`,
        [
          slug,
          row.id,
          next.name,
          next.kind,
          next.map_ref,
          next.location,
          next.purchase,
          next.warranty_ends,
          next.maintenance_schedule,
        ],
      )
      return
    }
    const qr = line(b.qrCode, 'QR code', 80)
    await db.query(
      `INSERT INTO infrastructure_assets(society,name,kind,qr_code,location,map_ref,purchase,warranty_ends,maintenance_schedule)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        slug,
        line(b.name, 'Name', 120),
        line(b.kind, 'Kind', 80),
        qr,
        b.location || {},
        b.mapRef ? line(b.mapRef, 'Map reference', 120) : null,
        b.purchase || {},
        b.warrantyEnds || null,
        b.maintenanceSchedule ? line(b.maintenanceSchedule, 'Schedule', 120) : null,
      ],
    )
    return
  }
  if (b.op === 'dispose') {
    deny(ctx.rights.edit)
    const row = await one(
      db,
      'SELECT * FROM infrastructure_assets WHERE society=$1 AND id=$2 AND disposed_at IS NULL FOR UPDATE',
      [slug, key(b.id)],
    )
    check(row, 'Asset not found.', 404)
    await db.query('UPDATE infrastructure_assets SET disposed_at=now(),version=version+1 WHERE id=$1', [row.id])
    return
  }
  if (b.op === 'remove') {
    deny(ctx.rights.delete)
    const row = await one(db, 'SELECT * FROM infrastructure_assets WHERE society=$1 AND id=$2 FOR UPDATE', [
      slug,
      key(b.id),
    ])
    check(row, 'Asset not found.', 404)
    await db.query('UPDATE water_points SET asset_id=NULL WHERE asset_id=$1', [row.id])
    await db.query('DELETE FROM asset_repairs WHERE asset_id=$1', [row.id])
    await db.query('DELETE FROM infrastructure_assets WHERE society=$1 AND id=$2', [slug, row.id])
    return
  }
  if (b.op === 'scan') {
    deny(ctx.rights.view)
    const row = await one(
      db,
      'SELECT * FROM infrastructure_assets WHERE society=$1 AND lower(qr_code)=lower($2) AND disposed_at IS NULL',
      [slug, line(b.qrCode, 'QR code', 80)],
    )
    check(row, 'No asset for this QR code.', 404)
    return { asset: row }
  }
  check(false, 'Unknown operation.', 400)
}

export async function assets(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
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
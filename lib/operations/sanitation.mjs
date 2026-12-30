import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { dateOnly } from '../access/core.mjs'
import { today } from '../org/model.mjs'
import { ticketRef, rights, guardModule } from './shared.mjs'
import { refreshOrg } from '../org/service.mjs'

const CODE = '29'

async function workspace(ctx) {
  const routes = await rows(
    ctx.db,
    'SELECT * FROM sanitation_routes WHERE society=$1 ORDER BY name',
    ctx.slug,
  )
  const runs = await rows(
    ctx.db,
    `SELECT r.*,t.name AS route_name FROM sanitation_runs r
     JOIN sanitation_routes t ON t.id=r.route_id
     WHERE r.society=$1 ORDER BY r.run_date DESC LIMIT 60`,
    ctx.slug,
  )
  return { version: ctx.settings.version, rights: ctx.rights, routes, runs }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  if (b.op === 'route') {
    deny(ctx.rights.create)
    if (b.id) {
      deny(ctx.rights.edit)
      const row = await one(
        db,
        'SELECT * FROM sanitation_routes WHERE society=$1 AND id=$2 FOR UPDATE',
        [slug, key(b.id)],
      )
      check(row && row.version === b.itemVersion, 'Route changed. Refresh.', 409)
      await db.query(
        `UPDATE sanitation_routes SET name=$3,area=$4,schedule_days=$5,vehicle=$6,crew=$7,version=version+1
         WHERE society=$1 AND id=$2`,
        [
          slug,
          row.id,
          line(b.name ?? row.name, 'Route name', 120),
          line(b.area ?? row.area, 'Area', 120),
          b.days || b.scheduleDays || row.schedule_days,
          b.vehicle ?? row.vehicle,
          b.crew || row.crew,
        ],
      )
      return
    }
    await db.query(
      `INSERT INTO sanitation_routes(society,name,area,schedule_days,vehicle,crew)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        line(b.name, 'Route name', 120),
        line(b.area, 'Area', 120),
        b.days || b.scheduleDays || [],
        b.vehicle ? line(b.vehicle, 'Vehicle', 80) : null,
        b.crew || [],
      ],
    )
    return
  }
  if (b.op === 'run') {
    deny(ctx.rights.edit)
    const route = await one(db, 'SELECT * FROM sanitation_routes WHERE society=$1 AND id=$2', [
      slug,
      key(b.routeId),
    ])
    check(route, 'Route not found.', 404)
    const runDate = dateOnly(b.date || today())
    await db.query(
      `INSERT INTO sanitation_runs(society,route_id,run_date,status,actor) VALUES($1,$2,$3,'Scheduled',$4)
       ON CONFLICT (society,route_id,run_date) DO NOTHING`,
      [slug, route.id, runDate, actor.login],
    )
    return
  }
  if (b.op === 'missed') {
    deny(ctx.rights.edit)
    const run = await one(
      db,
      `SELECT r.*,t.name AS route_name,t.area FROM sanitation_runs r
       JOIN sanitation_routes t ON t.id=r.route_id
       WHERE r.society=$1 AND r.id=$2 FOR UPDATE`,
      [slug, key(b.runId)],
    )
    check(run, 'Scheduled run not found.', 404)
    await db.query("UPDATE sanitation_runs SET missed=true,status='Missed',notes=$2 WHERE id=$1", [
      run.id,
      line(b.note || 'Missed pickup', 'Note', 300),
    ])
    if (ctx.society.modules['26'] === 'Enabled' && b.ticket) {
      const prop = await one(
        db,
        'SELECT id,holder FROM access_properties WHERE society=$1 AND retired_at IS NULL ORDER BY registered_at LIMIT 1',
        [slug],
      )
      check(prop, 'Add a property before logging complaints.')
      const reference = await ticketRef(db, slug)
      const details = {
        priority: 'High',
        location: run.area,
        source: { module: CODE, runId: run.id, routeId: run.route_id },
        updates: [{ at: new Date().toISOString(), actor: actor.login, text: 'Missed pickup reported' }],
      }
      await db.query(
        `INSERT INTO resident_records(society,property,person,kind,title,status,reference,details)
         VALUES($1,$2,$3,'Complaint',$4,'Open',$5,$6)`,
        [
          slug,
          prop.id,
          prop.holder,
          'Missed pickup · ' + run.route_name + ' · ' + run.run_date,
          reference,
          details,
        ],
      )
      await refreshOrg(ctx, b)
    }
    return
  }
  if (b.op === 'remove') {
    deny(ctx.rights.delete)
    if (b.kind === 'run') {
      const run = await one(db, 'SELECT * FROM sanitation_runs WHERE society=$1 AND id=$2', [slug, key(b.id)])
      check(run, 'Run not found.', 404)
      await db.query('DELETE FROM sanitation_runs WHERE society=$1 AND id=$2', [slug, run.id])
      return
    }
    const route = await one(db, 'SELECT * FROM sanitation_routes WHERE society=$1 AND id=$2 FOR UPDATE', [
      slug,
      key(b.id),
    ])
    check(route, 'Route not found.', 404)
    await db.query('DELETE FROM sanitation_runs WHERE society=$1 AND route_id=$2', [slug, route.id])
    await db.query('DELETE FROM sanitation_routes WHERE society=$1 AND id=$2', [slug, route.id])
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function sanitation(pool, slug, surface, token, q, b = null) {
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
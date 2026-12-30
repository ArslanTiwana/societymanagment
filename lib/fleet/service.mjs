import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows, number, dateOnly } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { rights, guardModule } from '../operations/shared.mjs'

const CODE = '35'
const KINDS = ['Vehicle', 'Machinery']

function whole(v, min, max) {
  if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) v = Number(v.trim())
  return number(v, min, max)
}

async function unitOf(db, slug, id) {
  const row = await one(
    db,
    `SELECT * FROM fleet_units WHERE society=$1 AND id=$2 AND status='Active' FOR UPDATE`,
    [slug, key(id)],
  )
  check(row, 'Fleet unit not found.', 404)
  return row
}

async function workspace(ctx) {
  const { db, slug } = ctx
  const units = await rows(db, 'SELECT * FROM fleet_units WHERE society=$1 ORDER BY name', slug)
  const assignments = await rows(
    db,
    `SELECT a.*,u.name AS unit_name,p.full_name,r.name AS route_name
     FROM fleet_assignments a
     JOIN fleet_units u ON u.id=a.unit_id
     LEFT JOIN access_people p ON p.id=a.person
     LEFT JOIN sanitation_routes r ON r.id=a.route_id
     WHERE a.society=$1 ORDER BY a.starts DESC LIMIT 120`,
    slug,
  )
  const fuel = await rows(
    db,
    `SELECT f.*,u.name AS unit_name FROM fleet_fuel f
     JOIN fleet_units u ON u.id=f.unit_id WHERE f.society=$1 ORDER BY f.filled_on DESC LIMIT 80`,
    slug,
  )
  const maintenance = await rows(
    db,
    `SELECT m.*,u.name AS unit_name FROM fleet_maintenance m
     JOIN fleet_units u ON u.id=m.unit_id WHERE m.society=$1 ORDER BY m.serviced_on DESC LIMIT 80`,
    slug,
  )
  const people = await rows(
    db,
    `SELECT id,full_name,login FROM access_people
     WHERE society=$1 AND kind IN ('employee','administrator') AND status='active' ORDER BY full_name`,
    slug,
  )
  const routes = await rows(db, 'SELECT id,name FROM sanitation_routes WHERE society=$1 ORDER BY name', slug)
  return {
    version: ctx.settings.version,
    rights: ctx.rights,
    units,
    assignments,
    fuel,
    maintenance,
    people,
    routes,
    options: { kinds: KINDS },
  }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  if (b.op === 'unit') {
    deny(ctx.rights.create)
    check(KINDS.includes(b.kind), 'Choose Vehicle or Machinery.')
    await db.query(
      `INSERT INTO fleet_units(society,kind,name,registration,actor) VALUES($1,$2,$3,$4,$5)`,
      [
        slug,
        b.kind,
        line(b.name, 'Name', 120),
        b.registration ? line(b.registration, 'Registration', 40) : null,
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'assign') {
    deny(ctx.rights.edit)
    const unit = await unitOf(db, slug, b.unitId)
    const person = b.person
      ? await one(
          db,
          `SELECT id FROM access_people WHERE society=$1 AND id=$2 AND kind IN ('employee','administrator')`,
          [slug, key(b.person)],
        )
      : null
    if (b.person) check(person, 'Employee not found.', 404)
    const route = b.routeId
      ? await one(db, 'SELECT * FROM sanitation_routes WHERE society=$1 AND id=$2', [slug, key(b.routeId)])
      : null
    if (b.routeId) check(route, 'Sanitation route not found.', 404)
    const starts = dateOnly(b.starts)
    const ends = b.ends ? dateOnly(b.ends) : null
    if (ends) check(ends >= starts, 'End date must follow the start date.')
    await db.query(
      `INSERT INTO fleet_assignments(society,unit_id,person,crew,route_id,starts,ends,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        slug,
        unit.id,
        person?.id || null,
        b.crew ? line(b.crew, 'Crew', 120) : '',
        route?.id || null,
        starts,
        ends,
        actor.login,
      ],
    )
    if (route)
      await db.query('UPDATE sanitation_routes SET vehicle=$3,version=version+1 WHERE society=$1 AND id=$2', [
        slug,
        route.id,
        unit.name,
      ])
    return
  }
  if (b.op === 'fuel') {
    deny(ctx.rights.create)
    const unit = await unitOf(db, slug, b.unitId)
    await db.query(
      `INSERT INTO fleet_fuel(society,unit_id,filled_on,litres,amount_pkr,actor) VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        unit.id,
        dateOnly(b.date),
        whole(b.litres, 1, 999999),
        whole(b.amount ?? 0, 0, 999999999),
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'service') {
    deny(ctx.rights.create)
    const unit = await unitOf(db, slug, b.unitId)
    await db.query(
      `INSERT INTO fleet_maintenance(society,unit_id,serviced_on,note,amount_pkr,actor)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        unit.id,
        dateOnly(b.date),
        line(b.note, 'Note', 400),
        whole(b.amount ?? 0, 0, 999999999),
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'retire') {
    deny(ctx.rights.edit)
    const unit = await unitOf(db, slug, b.id)
    await db.query(`UPDATE fleet_units SET status='Retired' WHERE society=$1 AND id=$2`, [slug, unit.id])
    return
  }
  if (b.op === 'remove') {
    deny(ctx.rights.delete)
    const tables = {
      unit: 'fleet_units',
      assign: 'fleet_assignments',
      fuel: 'fleet_fuel',
      service: 'fleet_maintenance',
    }
    const table = tables[b.kind]
    check(table, 'Unknown record type.', 400)
    const n = await db.query(`DELETE FROM ${table} WHERE society=$1 AND id=$2`, [slug, key(b.id)])
    check(n.rowCount, 'Record not found.', 404)
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function fleet(pool, slug, surface, token, q, b = null) {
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

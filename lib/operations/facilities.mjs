import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { dateOnly } from '../access/core.mjs'
import { today } from '../org/model.mjs'
import { ticketRef, rights, guardModule } from './shared.mjs'
import { refreshOrg } from '../org/service.mjs'

const CODE = '31'

async function workspace(ctx) {
  const facilities = await rows(
    ctx.db,
    'SELECT * FROM shared_facilities WHERE society=$1 ORDER BY name',
    ctx.slug,
  )
  const tasks = await rows(
    ctx.db,
    `SELECT t.*,f.name AS facility_name,p.full_name AS assignee_name
     FROM facility_schedules t
     JOIN shared_facilities f ON f.id=t.facility_id
     LEFT JOIN access_people p ON p.id=t.assigned_to
     WHERE t.society=$1 ORDER BY t.scheduled_on DESC LIMIT 80`,
    ctx.slug,
  )
  const staff = await rows(
    ctx.db,
    `SELECT id,full_name FROM access_people WHERE society=$1 AND kind='employee' AND status='active' ORDER BY full_name`,
    ctx.slug,
  )
  return { version: ctx.settings.version, rights: ctx.rights, facilities, tasks, staff }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  if (b.op === 'facility') {
    deny(ctx.rights.create)
    if (b.id) {
      deny(ctx.rights.edit)
      const row = await one(
        db,
        'SELECT * FROM shared_facilities WHERE society=$1 AND id=$2 FOR UPDATE',
        [slug, key(b.id)],
      )
      check(row && row.version === b.itemVersion, 'Facility changed. Refresh.', 409)
      await db.query(
        'UPDATE shared_facilities SET name=$3,kind=$4,location=$5,hours=$6,version=version+1 WHERE society=$1 AND id=$2',
        [
          slug,
          row.id,
          line(b.name ?? row.name, 'Name', 120),
          line(b.kind ?? row.kind, 'Kind', 80),
          b.location ?? row.location,
          b.hours ?? row.hours,
        ],
      )
      return
    }
    await db.query(
      'INSERT INTO shared_facilities(society,name,kind,location,hours) VALUES($1,$2,$3,$4,$5)',
      [
        slug,
        line(b.name, 'Name', 120),
        line(b.kind, 'Kind', 80),
        b.location || {},
        b.hours || {},
      ],
    )
    return
  }
  if (b.op === 'task') {
    deny(ctx.rights.edit)
    const facility = await one(db, 'SELECT id FROM shared_facilities WHERE society=$1 AND id=$2', [
      slug,
      key(b.facilityId),
    ])
    check(facility, 'Facility not found.', 404)
    const scheduled = dateOnly(b.date || today())
    const assignee = b.assignee ? key(b.assignee) : null
    await db.query(
      `INSERT INTO facility_schedules(society,facility_id,task,scheduled_on,assigned_to,actor)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [slug, facility.id, line(b.task, 'Task', 120), scheduled, assignee, actor.login],
    )
    return
  }
  if (b.op === 'inspect') {
    deny(ctx.rights.edit)
    const task = await one(
      db,
      'SELECT * FROM facility_schedules WHERE society=$1 AND id=$2 FOR UPDATE',
      [slug, key(b.id)],
    )
    check(task, 'Task not found.', 404)
    const notes = line(b.notes, 'Inspection notes', 500)
    let recordId = null
    if (b.reportDamage && ctx.society.modules['26'] === 'Enabled') {
      const prop = await one(
        db,
        'SELECT id,holder FROM access_properties WHERE society=$1 AND retired_at IS NULL ORDER BY registered_at LIMIT 1',
        [slug],
      )
      check(prop, 'Add a property before logging facility tickets.')
      const facility = await one(db, 'SELECT name FROM shared_facilities WHERE id=$1', [task.facility_id])
      const reference = await ticketRef(db, slug)
      const details = {
        priority: 'Normal',
        source: { module: CODE, facilityId: task.facility_id, taskId: task.id },
        updates: [{ at: new Date().toISOString(), actor: actor.login, text: 'Inspection finding' }],
      }
      const rec = await one(
        db,
        `INSERT INTO resident_records(society,property,person,kind,title,status,reference,details)
         VALUES($1,$2,$3,'Maintenance',$4,'Open',$5,$6) RETURNING id`,
        [
          slug,
          prop.id,
          prop.holder,
          'Facility damage · ' + facility.name,
          reference,
          details,
        ],
      )
      recordId = rec.id
      await refreshOrg(ctx, b)
    }
    await db.query(
      "UPDATE facility_schedules SET status='Completed',inspection_notes=$2,record_id=$3 WHERE id=$1",
      [task.id, notes, recordId],
    )
    return
  }
  if (b.op === 'remove') {
    deny(ctx.rights.delete)
    if (b.kind === 'task') {
      const n = await db.query('DELETE FROM facility_schedules WHERE society=$1 AND id=$2', [slug, key(b.id)])
      check(n.rowCount, 'Task not found.', 404)
      return
    }
    const row = await one(db, 'SELECT * FROM shared_facilities WHERE society=$1 AND id=$2 FOR UPDATE', [
      slug,
      key(b.id),
    ])
    check(row, 'Facility not found.', 404)
    await db.query('DELETE FROM facility_schedules WHERE society=$1 AND facility_id=$2', [slug, row.id])
    await db.query('DELETE FROM shared_facilities WHERE society=$1 AND id=$2', [slug, row.id])
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function facilities(pool, slug, surface, token, q, b = null) {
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
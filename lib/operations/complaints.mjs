import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { enabledOrg, readOrg } from '../org/model.mjs'
import { refreshOrg } from '../org/service.mjs'
import {
  rights,
  guardModule,
  ticketRef,
  parseDetails,
  pushUpdate,
  listTickets,
  categories,
  attachLine,
  deleteWorkItem,
} from './shared.mjs'

const CODE = '26'
const priorities = ['Low', 'Normal', 'High', 'Urgent']

async function workspace(ctx) {
  const properties = await rows(
    ctx.db,
    `SELECT id,address FROM access_properties WHERE society=$1 AND retired_at IS NULL ORDER BY address LIMIT 500`,
    ctx.slug,
  )
  const tickets = await listTickets(ctx)
  const photos = await rows(
    ctx.db,
    `SELECT id,record_id,label,name,mime,uploaded_at FROM ticket_attachments WHERE society=$1 ORDER BY uploaded_at DESC LIMIT 200`,
    ctx.slug,
  )
  return {
    version: ctx.settings.version,
    rights: ctx.rights,
    rules: ctx.society.rules.complaints,
    categories: await categories(ctx, ['26']),
    tickets: tickets.map((t) => ({
      ...t,
      details: parseDetails(t),
      late:
        !t.resolved_at &&
        Date.parse(t.due_at || t.submitted_at) +
          (ctx.society.rules.complaints.hours || 48) * 3600000 <
          Date.now(),
    })),
    photos,
    priorities,
    properties,
  }
}

async function mutate(ctx, b) {
  const { db, slug, actor, society } = ctx
  if (b.op === 'create') {
    deny(ctx.rights.create)
    const prop = await ctx.property(b.property)
    const person = ctx.surface === 'resident' ? actor.id : key(b.person || prop.holder)
    const priority = priorities.includes(b.priority) ? b.priority : 'Normal'
    const kind = b.kind === 'Maintenance' ? 'Maintenance' : 'Complaint'
    if (b.category) {
      deny(enabledOrg(society))
      const o = await readOrg(db, slug)
      check(
        o.routes.some((r) => r.id === b.category && r.module === CODE && !r.disabled),
        'Choose a valid category.',
      )
    }
    const reference = await ticketRef(db, slug)
    const hours = society.rules.complaints?.hours || 48
    const due = new Date(Date.now() + hours * 3600000)
    const details = {
      priority,
      location: b.location ? line(b.location, 'Location', 120) : null,
      updates: [{ at: new Date().toISOString(), actor: actor.login, text: 'Ticket opened' }],
      officeRecorded: ctx.surface !== 'resident',
    }
    const row = await one(
      db,
      `INSERT INTO resident_records(society,property,person,kind,title,status,category_id,reference,details,due_at)
       VALUES($1,$2,$3,$4,$5,'Open',$6,$7,$8,$9) RETURNING id`,
      [
        slug,
        prop.id,
        person,
        kind,
        line(b.title, 'Description', 150),
        b.category || null,
        reference,
        details,
        due,
      ],
    )
    if (b.attachment) {
      const file = attachLine(b.attachment)
      await db.query(
        `INSERT INTO ticket_attachments(society,record_id,label,name,mime,content,actor) VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [slug, row.id, file.label, file.name, file.mime, file.content, actor.login],
      )
    }
    await refreshOrg(ctx, b)
    return { id: row.id, reference }
  }
  const ticket = await one(
    db,
    `SELECT * FROM resident_records WHERE society=$1 AND id=$2 AND kind IN ('Complaint','Maintenance') FOR UPDATE`,
    [slug, key(b.id)],
  )
  check(ticket, 'Ticket not found.', 404)
  const work = await one(
    db,
    'SELECT * FROM work_items WHERE society=$1 AND request_id=$2 FOR UPDATE',
    [slug, ticket.id],
  )
  if (b.op === 'addUpdate') {
    deny(ctx.rights.edit)
    await pushUpdate(db, ticket.id, actor.login, line(b.text, 'Update', 500))
    return
  }
  if (b.op === 'attach') {
    deny(ctx.rights.edit || (ctx.surface === 'resident' && ticket.person === actor.id))
    const file = attachLine(b.attachment)
    await db.query(
      `INSERT INTO ticket_attachments(society,record_id,work_item_id,label,name,mime,content,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [slug, ticket.id, work?.id || null, file.label, file.name, file.mime, file.content, actor.login],
    )
    return
  }
  if (b.op === 'progress') {
    deny(ctx.rights.edit)
    check(['Open', 'In progress', 'Waiting'].includes(b.stage), 'Choose a stage.')
    await db.query('UPDATE resident_records SET status=$2 WHERE id=$1', [
      ticket.id,
      b.stage === 'Open' ? 'Open' : 'In progress',
    ])
    if (work)
      await db.query('UPDATE work_items SET stage=$2 WHERE id=$1', [work.id, b.stage])
    await pushUpdate(db, ticket.id, actor.login, b.note ? line(b.note, 'Update', 500) : 'Stage · ' + b.stage)
    return
  }
  if (b.op === 'escalate') {
    deny(ctx.rights.edit)
    check(work && !work.resolved_at, 'This ticket is already closed.')
    await db.query('UPDATE work_items SET escalated=true WHERE id=$1', [work.id])
    await pushUpdate(db, ticket.id, actor.login, 'Escalated for supervisor review')
    return
  }
  if (b.op === 'close') {
    deny(ctx.rights.edit)
    const note = line(b.note, 'Closure note', 300)
    await db.query("UPDATE resident_records SET status='Closed' WHERE id=$1", [ticket.id])
    if (work)
      await db.query(
        "UPDATE work_items SET resolved_at=now(),resolution=$2,resolved_by=$3,resolved_staff=$4 WHERE id=$1",
        [
          work.id,
          'Closed · ' + note,
          actor.super ? actor.id : null,
          actor.super ? null : actor.id,
        ],
      )
    await pushUpdate(db, ticket.id, actor.login, 'Closed · ' + note)
    return
  }
  if (b.op === 'reopen') {
    const resident = ctx.surface === 'resident' && ticket.person === actor.id
    deny(resident || ctx.rights.edit)
    const details = parseDetails(ticket)
    details.reopens = [...(details.reopens || []), { at: new Date().toISOString(), actor: actor.login }]
    await db.query(
      "UPDATE resident_records SET status='Open',details=$2 WHERE id=$1",
      [ticket.id, details],
    )
    if (work && work.resolved_at)
      await db.query(
        "UPDATE work_items SET resolved_at=NULL,resolution=NULL,stage='Open',escalated=false WHERE id=$1",
        [work.id],
      )
    await pushUpdate(db, ticket.id, actor.login, 'Ticket reopened')
    return
  }
  if (b.op === 'rate') {
    deny(ctx.surface === 'resident' && ticket.person === actor.id)
    check(ticket.status === 'Closed', 'Rate the ticket after it is resolved.')
    check(society.features['26']?.ratings !== false, 'Ratings are disabled for this society.')
    const rating = Number(b.rating)
    check(Number.isInteger(rating) && rating >= 1 && rating <= 5, 'Choose a rating from 1 to 5.')
    const details = parseDetails(ticket)
    details.rating = rating
    details.ratingNote = b.note ? line(b.note, 'Feedback', 300) : null
    await db.query('UPDATE resident_records SET details=$2 WHERE id=$1', [ticket.id, details])
    return
  }
  if (b.op === 'remove') {
    deny(ctx.rights.delete && ctx.surface !== 'resident')
    if (work) await deleteWorkItem(db, work.id)
    await db.query('DELETE FROM ticket_attachments WHERE record_id=$1', [ticket.id])
    await db.query('UPDATE tanker_requests SET record_id=NULL WHERE record_id=$1', [ticket.id])
    await db.query('UPDATE facility_schedules SET record_id=NULL WHERE record_id=$1', [ticket.id])
    await db.query(
      `DELETE FROM resident_records WHERE society=$1 AND id=$2 AND kind IN ('Complaint','Maintenance')`,
      [slug, ticket.id],
    )
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function complaints(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff', 'resident'].includes(surface) && token)
  if (q.attachment) {
    const row = await one(
      pool,
      `SELECT a.* FROM ticket_attachments a JOIN resident_records r ON r.id=a.record_id
       WHERE a.society=$1 AND a.id=$2 AND r.kind IN ('Complaint','Maintenance')`,
      [slug, key(q.attachment)],
    )
    check(row, 'Attachment not found.', 404)
    return { name: row.name, mime: row.mime, content: row.content }
  }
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
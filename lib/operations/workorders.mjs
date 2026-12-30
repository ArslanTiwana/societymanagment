import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows, number, dateOnly } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { refreshOrg } from '../org/service.mjs'
import { rights, guardModule, attachLine, listTickets, deleteWorkItem } from './shared.mjs'

const CODE = '27'
const OPEN_STAGES = ['Open', 'In progress', 'Waiting']

function intId(value) {
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  return number(n, 1, 2147483647)
}

function stageOf(value, fallback = 'Open') {
  const stage = value || fallback
  check(OPEN_STAGES.includes(stage), 'Choose Open, In progress or Waiting.')
  return stage
}

async function fieldEmployee(db, slug, id) {
  if (!id) return null
  const p = await one(
    db,
    `SELECT id FROM access_people WHERE society=$1 AND id=$2 AND kind='employee' AND status='active'`,
    [slug, key(id)],
  )
  check(p, 'Assign a field employee.')
  return p.id
}

async function workspace(ctx) {
  const { db, slug } = ctx
  const orders = await rows(
    db,
    `SELECT w.*,r.reference AS ticket_ref,r.id AS ticket_id,r.title AS ticket_title,p.address,
     pw.id AS parent_work_id,e.full_name AS assignee_name
     FROM work_items w
     LEFT JOIN work_items pw ON pw.id=w.parent_id
     LEFT JOIN resident_records r ON r.id=COALESCE(pw.request_id,(w.routing->>'ticketId')::uuid)
     LEFT JOIN access_properties p ON p.id=r.property
     LEFT JOIN access_people e ON e.id=w.assigned_to
     WHERE w.society=$1 AND w.module=$2 ORDER BY w.id DESC LIMIT 200`,
    slug,
    CODE,
  )
  const tickets = await listTickets(ctx)
  const staff = await rows(
    db,
    `SELECT id,full_name FROM access_people WHERE society=$1 AND kind='employee' AND status='active' ORDER BY full_name`,
    slug,
  )
  const assets = await rows(
    db,
    `SELECT id,name,qr_code FROM infrastructure_assets WHERE society=$1 AND disposed_at IS NULL ORDER BY name`,
    slug,
  )
  return {
    version: ctx.settings.version,
    rights: ctx.rights,
    tickets,
    staff,
    assets,
    stages: OPEN_STAGES,
    orders: orders.map((o) => ({
      ...o,
      field: o.snapshots?.field || {},
    })),
  }
}

async function mutate(ctx, b) {
  const { db, slug, actor, society } = ctx
  if (b.op === 'create') {
    deny(ctx.rights.create)
    const parent = await one(
      db,
      `SELECT w.*,r.id AS ticket FROM work_items w
       JOIN resident_records r ON r.id=w.request_id
       WHERE w.society=$1 AND w.id=$2 AND w.module='26' AND w.resolved_at IS NULL`,
      [slug, intId(b.ticketWorkId)],
    )
    check(parent, 'Open complaint work item not found.', 404)
    const scheduled = b.date || b.scheduled ? dateOnly(b.date || b.scheduled) : null
    const assignee = await fieldEmployee(db, slug, b.assignee)
    const stage = stageOf(b.stage)
    const snapshots = {
      complaints: society.rules.complaints,
      field: { scheduled, materials: [], photos: [], cost: 0, verified: false },
    }
    const row = await one(
      db,
      `INSERT INTO work_items(society,module,title,parent_id,snapshots,routing,assigned_to,stage)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [
        slug,
        CODE,
        line(b.title, 'Work order title', 150),
        parent.id,
        snapshots,
        { ticketWorkId: parent.id, ticketId: parent.ticket, openedBy: actor.login },
        assignee,
        stage,
      ],
    )
    await refreshOrg(ctx, b)
    return { id: row.id }
  }
  if (b.op === 'remove') {
    deny(ctx.rights.delete)
    const row = await one(
      db,
      'SELECT * FROM work_items WHERE society=$1 AND id=$2 AND module=$3',
      [slug, intId(b.id), CODE],
    )
    check(row, 'Work order not found.', 404)
    await deleteWorkItem(db, row.id)
    return
  }
  const order = await one(
    db,
    'SELECT * FROM work_items WHERE society=$1 AND id=$2 AND module=$3 FOR UPDATE',
    [slug, intId(b.id), CODE],
  )
  check(order && !order.resolved_at, 'Work order not open.', 409)
  const field = { ...(order.snapshots?.field || {}) }
  if (b.op === 'schedule') {
    deny(ctx.rights.edit)
    if (b.date || b.scheduled) field.scheduled = dateOnly(b.date || b.scheduled)
    const assignee = await fieldEmployee(db, slug, b.assignee)
    if (b.assignee) deny(ctx.rights.reassign || ctx.actor.super)
    const stage = b.stage ? stageOf(b.stage, order.stage) : order.stage
    await db.query(
      `UPDATE work_items SET snapshots=jsonb_set(COALESCE(snapshots,'{}'::jsonb),'{field}',$2::jsonb),
       assigned_to=COALESCE($3,assigned_to),stage=$4 WHERE id=$1`,
      [order.id, JSON.stringify(field), assignee, stage],
    )
    return
  }
  if (b.op === 'report') {
    deny(ctx.rights.edit || order.assigned_to === ctx.actor.id)
    const name = line(b.material, 'Material', 80)
    const qty = number(b.qty ?? 1, 1, 9999)
    const cost = number(b.cost ?? 0, 0, 999999999)
    field.materials = [...(field.materials || []), { name, qty, cost }]
    field.cost = (field.cost || 0) + cost
    if (b.photo) {
      const file = attachLine(b.photo)
      const rec = order.routing?.ticketId
      if (rec) {
        await db.query(
          `INSERT INTO ticket_attachments(society,record_id,work_item_id,label,name,mime,content,actor)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            slug,
            key(rec),
            order.id,
            file.label,
            file.name,
            file.mime,
            file.content,
            actor.login,
          ],
        )
      }
      field.photos = [...(field.photos || []), file.label]
    }
    await db.query(
      'UPDATE work_items SET stage=$2,snapshots=jsonb_set(snapshots,$3,$4::jsonb) WHERE id=$1',
      [order.id, 'In progress', '{field}', field],
    )
    const ticketId = order.routing?.ticketId
    if (ticketId)
      await db.query("UPDATE resident_records SET status='In progress' WHERE id=$1", [key(ticketId)])
    return
  }
  if (b.op === 'verify') {
    deny(ctx.rights.approve)
    field.verified = true
    field.verifiedAt = new Date().toISOString()
    field.verifiedBy = actor.login
    await db.query(
      'UPDATE work_items SET stage=$2,snapshots=jsonb_set(snapshots,$3,$4::jsonb),resolved_at=now(),resolution=$5,resolved_by=$6,resolved_staff=$7 WHERE id=$1',
      [
        order.id,
        'Completed',
        '{field}',
        field,
        'Verified on site',
        actor.super ? actor.id : null,
        actor.super ? null : actor.id,
      ],
    )
    if (b.assetId) {
      check(ctx.society.modules['28'] === 'Enabled', 'Enable infrastructure assets to link repairs.', 409)
      const asset = await one(
        db,
        'SELECT id FROM infrastructure_assets WHERE society=$1 AND id=$2 AND disposed_at IS NULL',
        [slug, key(b.assetId)],
      )
      check(asset, 'Asset not found.')
      const cost = field.cost || 0
      await db.query(
        `INSERT INTO asset_repairs(society,asset_id,work_item_id,cost_pkr,note,actor)
         VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT (work_item_id) DO NOTHING`,
        [slug, asset.id, order.id, cost, line(b.note || 'Field repair', 'Note', 300), actor.login],
      )
    }
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function workorders(pool, slug, surface, token, q, b = null) {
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
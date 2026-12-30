import { one } from '../data.mjs'
import { deny, rows } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { check, line } from '../validation.mjs'
import { readOrg, enabledOrg } from '../org/model.mjs'

export function guardModule(ctx, code) {
  deny(ctx.society.modules[code] === 'Enabled' && can(ctx.actor, code + ':View'))
}

export function rights(ctx, code) {
  const { actor, society } = ctx
  const on = society.modules[code] === 'Enabled' && can(actor, code + ':View')
  const act = (a) => on && can(actor, code + ':' + a)
  return {
    view: on,
    create: act('Create'),
    edit: act('Edit'),
    delete: act('Delete'),
    approve: act('Approve'),
    reassign: can(actor, 'Reassign work'),
    super: actor.super,
  }
}

export async function deleteWorkItem(db, id) {
  const kids = await rows(db, 'SELECT id FROM work_items WHERE parent_id=$1', id)
  for (const k of kids) await deleteWorkItem(db, k.id)
  await db.query('DELETE FROM work_handover WHERE item=$1', [id])
  await db.query('UPDATE dashboard_notices SET work_id=NULL WHERE work_id=$1', [id])
  await db.query('DELETE FROM ticket_attachments WHERE work_item_id=$1', [id])
  await db.query('DELETE FROM asset_repairs WHERE work_item_id=$1', [id])
  await db.query('DELETE FROM work_items WHERE id=$1', [id])
}

export async function ticketRef(db, slug) {
  const year = new Date().getFullYear()
  const n = await one(
    db,
    `SELECT count(*)::int AS c FROM resident_records WHERE society=$1 AND kind IN ('Complaint','Maintenance') AND reference LIKE $2`,
    [slug, 'CMP-' + year + '-%'],
  )
  return `CMP-${year}-${String((n?.c || 0) + 1).padStart(4, '0')}`
}

export function parseDetails(row) {
  return typeof row.details === 'object' && row.details ? row.details : {}
}

export async function pushUpdate(db, id, actor, text) {
  const row = await one(db, 'SELECT details FROM resident_records WHERE id=$1 FOR UPDATE', [id])
  const details = parseDetails(row)
  details.updates = [...(details.updates || []), { at: new Date().toISOString(), actor, text }]
  await db.query('UPDATE resident_records SET details=$2 WHERE id=$1', [id, details])
}

export async function categories(ctx, modules = ['26']) {
  if (!enabledOrg(ctx.society)) return []
  const o = await readOrg(ctx.db, ctx.slug)
  return o.routes
    .filter((r) => !r.disabled && modules.includes(r.module) && ctx.society.modules[r.module] === 'Enabled')
    .map(({ id, module, name }) => ({ id, module, name }))
}

export async function listTickets(ctx) {
  const { db, slug } = ctx
  return rows(
    db,
    `SELECT r.id,r.reference,r.kind,r.title,r.status,r.person,r.property,r.category_id,r.details,r.due_at,
     p.address,u.full_name AS submitter,w.id AS work_id,w.stage,w.assigned_to,w.escalated,w.department,w.resolved_at
     FROM resident_records r
     JOIN access_properties p ON p.id=r.property
     JOIN access_people u ON u.id=r.person
     LEFT JOIN work_items w ON w.request_id=r.id
     WHERE r.society=$1 AND r.kind IN ('Complaint','Maintenance')
     ORDER BY r.issued_on DESC,r.reference DESC NULLS LAST`,
    slug,
  )
}

export function attachLine(b) {
  check(b.label && b.name && b.data, 'Attach a labelled file.')
  const mime = line(b.mime || 'image/jpeg', 'MIME type', 80)
  check(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mime), 'Use JPEG, PNG, WebP or PDF.')
  const content = Buffer.from(b.data, 'base64')
  check(content.length > 0 && content.length <= 4_000_000, 'Each file must be under 4 MB.')
  return { label: line(b.label, 'Label', 80), name: line(b.name, 'Filename', 120), mime, content }
}
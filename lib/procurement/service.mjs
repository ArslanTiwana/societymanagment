import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows, number } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { rights, guardModule } from '../operations/shared.mjs'
import { submitWork } from '../societies.mjs'

const CODE = '33'

function whole(v, min, max) {
  if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) v = Number(v.trim())
  return number(v, min, max)
}

async function workspace(ctx) {
  const { db, slug } = ctx
  const vendors = await rows(db, 'SELECT * FROM vendors WHERE society=$1 ORDER BY name', slug)
  const orders = await rows(
    db,
    `SELECT o.*,v.name AS vendor_name FROM purchase_orders o
     JOIN vendors v ON v.id=o.vendor_id WHERE o.society=$1 ORDER BY o.created_at DESC LIMIT 120`,
    slug,
  )
  const stock = await rows(db, 'SELECT * FROM inventory_items WHERE society=$1 ORDER BY name', slug)
  const moves = await rows(
    db,
    `SELECT m.*,i.name AS item_name FROM inventory_moves m
     JOIN inventory_items i ON i.id=m.item_id WHERE m.society=$1 ORDER BY m.created_at DESC LIMIT 120`,
    slug,
  )
  return { version: ctx.settings.version, rights: ctx.rights, vendors, orders, stock, moves }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  if (b.op === 'vendor') {
    deny(ctx.rights.create)
    if (b.id) {
      deny(ctx.rights.edit)
      const row = await one(db, 'SELECT * FROM vendors WHERE society=$1 AND id=$2 FOR UPDATE', [slug, key(b.id)])
      check(row, 'Vendor not found.', 404)
      await db.query('UPDATE vendors SET name=$3,contact=$4,note=$5 WHERE society=$1 AND id=$2', [
        slug,
        row.id,
        line(b.name ?? row.name, 'Vendor name', 120),
        b.contact != null ? line(b.contact, 'Contact', 80) : row.contact,
        b.note != null ? line(b.note, 'Note', 400) : row.note,
      ])
      return
    }
    await db.query('INSERT INTO vendors(society,name,contact,note,actor) VALUES($1,$2,$3,$4,$5)', [
      slug,
      line(b.name, 'Vendor name', 120),
      b.contact ? line(b.contact, 'Contact', 80) : '',
      b.note ? line(b.note, 'Note', 400) : '',
      actor.login,
    ])
    return
  }
  if (b.op === 'order') {
    deny(ctx.rights.create)
    const vendor = await one(db, 'SELECT * FROM vendors WHERE society=$1 AND id=$2', [slug, key(b.vendorId)])
    check(vendor, 'Vendor not found.', 404)
    await db.query(
      `INSERT INTO purchase_orders(society,vendor_id,title,amount_pkr,actor) VALUES($1,$2,$3,$4,$5)`,
      [
        slug,
        vendor.id,
        line(b.title, 'Order title', 150),
        whole(b.amount, 0, 999999999),
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'submit') {
    deny(ctx.rights.edit)
    const row = await one(db, 'SELECT * FROM purchase_orders WHERE society=$1 AND id=$2 FOR UPDATE', [
      slug,
      key(b.id),
    ])
    check(row && row.status === 'Draft', 'Only a draft order can be submitted.', 409)
    const vendor = await one(db, 'SELECT name FROM vendors WHERE id=$1', [row.vendor_id])
    const work = await submitWork(db, ctx.society, CODE, 'Purchase order · ' + vendor.name, {
      purchase_order: row.id,
    })
    await db.query(
      `UPDATE purchase_orders SET status='Submitted',work_id=$3,version=version+1 WHERE society=$1 AND id=$2`,
      [slug, row.id, work.id],
    )
    return
  }
  if (b.op === 'decide') {
    deny(ctx.rights.approve)
    check(['Approved', 'Rejected'].includes(b.status), 'Approve or reject the purchase order.')
    const row = await one(db, 'SELECT * FROM purchase_orders WHERE society=$1 AND id=$2 FOR UPDATE', [
      slug,
      key(b.id),
    ])
    check(row && row.status === 'Submitted', 'This order is not waiting for approval.', 409)
    await db.query(
      `UPDATE purchase_orders SET status=$3,version=version+1 WHERE society=$1 AND id=$2`,
      [slug, row.id, b.status],
    )
    if (row.work_id)
      await db.query(
        `UPDATE work_items SET resolved_at=now(),resolution=$2,resolved_by=$3,resolved_staff=$4
         WHERE society=$1 AND id=$5 AND resolved_at IS NULL`,
        [slug, b.status, actor.super ? actor.id : null, actor.super ? null : actor.id, row.work_id],
      )
    return
  }
  if (b.op === 'stock') {
    deny(ctx.rights.create)
    await db.query('INSERT INTO inventory_items(society,name,unit,quantity) VALUES($1,$2,$3,0)', [
      slug,
      line(b.name, 'Item name', 120),
      b.unit ? line(b.unit, 'Unit', 40) : 'unit',
    ])
    return
  }
  if (b.op === 'move') {
    deny(ctx.rights.edit)
    check(['In', 'Out'].includes(b.direction), 'Choose In or Out.')
    const item = await one(db, 'SELECT * FROM inventory_items WHERE society=$1 AND id=$2 FOR UPDATE', [
      slug,
      key(b.itemId),
    ])
    check(item, 'Stock item not found.', 404)
    const qty = whole(b.quantity, 1, 999999999)
    const next = b.direction === 'In' ? item.quantity + qty : item.quantity - qty
    check(next >= 0, 'Not enough stock for this issue.', 409)
    const po = b.poId
      ? await one(db, 'SELECT id FROM purchase_orders WHERE society=$1 AND id=$2', [slug, key(b.poId)])
      : null
    if (b.poId) check(po, 'Purchase order not found.', 404)
    await db.query('UPDATE inventory_items SET quantity=$2 WHERE id=$1', [item.id, next])
    await db.query(
      `INSERT INTO inventory_moves(society,item_id,po_id,direction,quantity,note,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        slug,
        item.id,
        po?.id || null,
        b.direction,
        qty,
        b.note ? line(b.note, 'Note', 400) : '',
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'remove') {
    deny(ctx.rights.delete)
    const tables = { vendor: 'vendors', order: 'purchase_orders', stock: 'inventory_items', move: 'inventory_moves' }
    const table = tables[b.kind]
    check(table, 'Unknown record type.', 400)
    if (b.kind === 'order') {
      const row = await one(db, 'SELECT * FROM purchase_orders WHERE society=$1 AND id=$2', [slug, key(b.id)])
      check(row && row.status === 'Draft', 'Only a draft order can be removed.', 409)
    }
    if (b.kind === 'vendor') {
      const used = await one(db, 'SELECT 1 FROM purchase_orders WHERE society=$1 AND vendor_id=$2', [
        slug,
        key(b.id),
      ])
      check(!used, 'Remove purchase orders for this vendor first.', 409)
    }
    const n = await db.query(`DELETE FROM ${table} WHERE society=$1 AND id=$2`, [slug, key(b.id)])
    check(n.rowCount, 'Record not found.', 404)
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function procurement(pool, slug, surface, token, q, b = null) {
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

import { one, transaction } from '../data.mjs'
import { context, rows, finishDepartures, deny, key, dateOnly, number } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { check, line } from '../validation.mjs'
import { classify } from '../dashboard/metrics.mjs'
import { defaults, styles, statusKeys, kinds, simplePolygon, rowTitle } from './options.mjs'
import { shownLocation, locationValues, writeLocation, readdress } from './location.mjs'
import { readable, upload, filePart, alignment } from './files.mjs'

function rights(ctx) {
  const { actor, society } = ctx
  const has = (k) => can(actor, '05:' + k)
  deny(society.modules['05'] === 'Enabled' && has('View'))
  const records = can(actor, 'View land records'),
    registry = society.modules['06'] === 'Enabled' && can(actor, '06:View')
  return {
    records,
    ownership: records && can(actor, 'View land ownership'),
    disputes: records && can(actor, 'View land disputes'),
    registry,
    create: has('Create'),
    edit: has('Edit'),
    remove: has('Delete'),
    configure: !!actor.super && society.modules['06'] === 'Enabled',
  }
}
async function view(ctx, settings) {
  const { slug, db, actor, rights: r, levels } = ctx
  const properties = (
    await rows(
      db,
      'SELECT id,address,facts,location,building_id FROM access_properties WHERE society=$1 AND retired_at IS NULL ORDER BY address',
      slug,
    )
  ).map((p) => {
    const { status, complete, partial, occupied } = classify(p)
    const { type, size, building } = p.facts
    return {
      id: p.id,
      unit: !!p.building_id,
      address: p.address,
      location: shownLocation(levels, p.location),
      type,
      size,
      complete,
      status,
      color:
        type === 'Commercial'
          ? 'Commercial'
          : partial
            ? 'Partial'
            : occupied
              ? 'Occupied'
              : building
                ? 'Construction'
                : status === 'Vacant plot'
                  ? 'Vacant'
                  : status === 'Unoccupied'
                    ? 'Unoccupied'
                    : 'Other',
    }
  })
  const parcels = r.records
    ? await rows(
        db,
        `SELECT p.id,mouza,khasra,khewat,khatooni,area,notes${r.ownership ? ',acquisition,owners' : ''}${r.disputes ? ',disputes' : ''},
 ARRAY(SELECT l.property FROM land_links l JOIN access_properties ap ON ap.id=l.property WHERE l.society=p.society AND l.parcel=p.id AND ap.retired_at IS NULL) AS properties FROM land_parcels p WHERE society=$1 ORDER BY mouza,khasra`,
        slug,
      )
    : []
  const features = await rows(
    db,
    `SELECT id,name,kind,points,width,property,parcel FROM land_features WHERE society=$1 AND NOT archived AND (kind<>'Parcel' OR $2) ORDER BY created_at,id`,
    slug,
    r.records,
  )
  const files = (
    await rows(
      db,
      'SELECT id,title,filename,reference,kind,parcel,mime,bytes,published_at,uploaded_by,alignment FROM land_files WHERE society=$1 AND published_at IS NOT NULL ORDER BY published_at DESC',
      slug,
    )
  ).filter((f) => readable(r, f.kind))
  const pref = await one(db, 'SELECT preferences FROM map_preferences WHERE society=$1 AND principal=$2', [
    slug,
    actor.id,
  ])
  return {
    ...settings,
    levels,
    properties,
    rights: r,
    parcels: parcels.map((p) => ({ ...p, label: rowTitle(p) })),
    features,
    files,
    preferences: pref?.preferences || defaults,
  }
}
async function shape(ctx, b) {
  const { db, slug, rights: r } = ctx
  const old = b.id
    ? await one(db, 'SELECT * FROM land_features WHERE society=$1 AND id=$2 AND NOT archived', [
        slug,
        key(b.id),
      ])
    : null
  if (b.id) check(old, 'Feature unavailable.', 404)
  if (old?.kind === 'Parcel' || b.kind === 'Parcel') deny(r.records)
  if (b.op === 'archive') {
    deny(old && r.remove)
    await db.query('UPDATE land_features SET archived=true WHERE society=$1 AND id=$2', [slug, old.id])
    return ctx.record('Archive shape', old.id, old, null)
  }
  deny(old ? r.edit : r.create)
  const { kind, points } = b
  check(kinds.includes(kind) && (!old || old.kind === kind), 'Select a valid layer.')
  check(
    Array.isArray(points) &&
      points.length <= 500 &&
      points.every(
        (p) =>
          Array.isArray(p) && p.length === 2 && p.every((x) => Number.isFinite(x) && Math.abs(x) <= 10000),
      ),
    'Use up to 500 points within the plan.',
  )
  check(new Set(points.map((p) => p.join(','))).size === points.length, 'Remove duplicate corners.')
  check(
    kind === 'Label'
      ? points.length === 1
      : kind === 'Road'
        ? points.length >= 2
        : points.length >= 3 && simplePolygon(points),
    'Draw a valid shape with no crossing edges.',
  )
  const property = kind === 'Plot' && b.property ? key(b.property) : null
  if (property) {
    await ctx.property(property)
    const same = await one(
      db,
      'SELECT id FROM land_features WHERE society=$1 AND property=$2 AND NOT archived',
      [slug, property],
    )
    check(
      !same || same.id === old?.id,
      'That property already has a mapped boundary. Edit its existing shape.',
      409,
    )
  }
  const parcel = kind === 'Parcel' ? key(b.parcel) : null
  if (parcel)
    check(
      await one(db, 'SELECT id FROM land_parcels WHERE society=$1 AND id=$2', [slug, parcel]),
      'Select a land record.',
    )
  const args = [
    slug,
    kind,
    line(b.name, 'Feature name', 100),
    JSON.stringify(points),
    kind === 'Road' ? number(b.width, 2, 150) : 18,
    property,
    parcel,
  ]
  const result = old
    ? await one(
        db,
        'UPDATE land_features SET kind=$2,name=$3,points=$4,width=$5,property=$6,parcel=$7 WHERE society=$1 AND id=$8 RETURNING *',
        [...args, old.id],
      )
    : await one(
        db,
        'INSERT INTO land_features(society,kind,name,points,width,property,parcel) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
        args,
      )
  return ctx.record(old ? 'Edit shape' : 'Draw shape', result.id, old, result)
}
const optional = (v, n = 200) => (v ? line(v, 'Field', n) : '')
const day = (v) => (v ? dateOnly(v) : '')
async function parcel(ctx, b) {
  const { db, slug, rights: r } = ctx
  deny(r.records && (b.id ? r.edit : r.create))
  const old = b.id
    ? await one(
        db,
        'SELECT *, ARRAY(SELECT property FROM land_links WHERE society=$1 AND parcel=$2) AS properties FROM land_parcels WHERE society=$1 AND id=$2',
        [slug, key(b.id)],
      )
    : null
  if (b.id) check(old, 'Land record not found.', 404)
  const a = b.acquisition || {}
  let acquisition = old?.acquisition || {},
    owners = old?.owners || [],
    disputes = old?.disputes || []
  if (r.ownership) {
    acquisition = {
      seller: optional(a.seller),
      date: day(a.date),
      deed: optional(a.deed),
      mutation: optional(a.mutation),
      price: a.price == null || a.price === '' ? null : number(a.price, 0, Number.MAX_SAFE_INTEGER),
    }
    check(Array.isArray(b.owners) && b.owners.length <= 500)
    owners = b.owners.map((o) => {
      check(o && (!o.to || !o.from || o.from <= o.to), 'End date cannot precede ownership.')
      return {
        name: line(o.name, 'Owner'),
        share: line(o.share, 'Share', 50),
        from: day(o.from),
        to: day(o.to),
      }
    })
  } else deny(!b.owners && !b.acquisition)
  if (r.disputes) {
    check(Array.isArray(b.disputes) && b.disputes.length <= 500)
    disputes = b.disputes.map((d) => {
      check(['Open', 'Resolved', 'Withdrawn'].includes(d?.status))
      return {
        reference: line(d.reference, 'Case reference'),
        party: optional(d.party),
        status: d.status,
        date: day(d.date),
        notes: optional(d.notes, 1000),
      }
    })
  } else deny(!b.disputes)
  check(Array.isArray(b.properties) && new Set(b.properties).size === b.properties.length)
  const links = b.properties.map(key)
  const count = await one(
    db,
    'SELECT count(*)::int AS n FROM access_properties WHERE society=$1 AND retired_at IS NULL AND id=ANY($2::uuid[])',
    [slug, links],
  )
  check(count.n === links.length, 'Select properties within this society.')
  const args = [
    slug,
    line(b.mouza, 'Mouza'),
    line(b.khasra, 'Khasra'),
    line(b.khewat, 'Khewat'),
    optional(b.khatooni),
    line(b.area, 'Area'),
    optional(b.notes, 1000),
    acquisition,
    JSON.stringify(owners),
    JSON.stringify(disputes),
  ]
  const result = old
    ? await one(
        db,
        `UPDATE land_parcels SET mouza=$2,khasra=$3,khewat=$4,khatooni=$5,area=$6,notes=$7,acquisition=$8,owners=$9,disputes=$10 WHERE society=$1 AND id=$11 RETURNING *`,
        [...args, old.id],
      )
    : await one(
        db,
        `INSERT INTO land_parcels(society,mouza,khasra,khewat,khatooni,area,notes,acquisition,owners,disputes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        args,
      )
  await db.query(
    'DELETE FROM land_links WHERE society=$1 AND parcel=$2 AND property IN (SELECT id FROM access_properties WHERE society=$1 AND retired_at IS NULL)',
    [slug, result.id],
  )
  await db.query('INSERT INTO land_links SELECT $1,$2,unnest($3::uuid[])', [slug, result.id, links])
  return ctx.record(old ? 'Edit land record' : 'Add land record', result.id, old, {
    ...result,
    properties: links,
  })
}

async function change(ctx, s, b) {
  const { db, slug, actor, rights: r, levels } = ctx
  const { op } = b
  if (op === 'preferences') {
    const { style, hidden, labels, footprints, overlay, opacity } = b
    check(
      styles.includes(style) &&
        Array.isArray(hidden) &&
        hidden.length <= kinds.length &&
        hidden.every((k) => kinds.includes(k)),
    )
    check([labels, footprints, overlay].every((x) => typeof x === 'boolean'))
    const preferences = { style, hidden, labels, footprints, overlay, opacity: number(opacity, 0, 100) }
    await db.query(
      'INSERT INTO map_preferences VALUES($1,$2,$3) ON CONFLICT(society,principal) DO UPDATE SET preferences=$3',
      [slug, actor.id, preferences],
    )
    return { ok: true }
  }
  if (['begin', 'chunk', 'finish'].includes(op)) return upload(ctx, b)
  check(b.version === s.version, 'The map changed. Reload to see the latest version before editing.', 409)
  if (op === 'feature' || op === 'archive') return shape(ctx, b)
  if (op === 'parcel') return parcel(ctx, b)
  deny(r.edit)
  if (op === 'palette') {
    deny(actor.super)
    const palette = {}
    for (const k of statusKeys) {
      check(/^#[\da-fA-F]{6}$/.test(b.palette?.[k]), 'Choose a colour for each status.')
      palette[k] = b.palette[k]
    }
    await db.query('UPDATE land_settings SET palette=$2 WHERE society=$1', [slug, palette])
    return ctx.record('Status colours', null, s.palette, palette)
  }
  if (op === 'plan') {
    const id = b.id ? key(b.id) : null
    let previous = null
    if (id) {
      const f = await one(
        db,
        "SELECT alignment,mime FROM land_files WHERE society=$1 AND id=$2 AND kind='Master plan' AND published_at IS NOT NULL",
        [slug, id],
      )
      check(f, 'Select a published plan.')
      previous = f.alignment
      const a = alignment(b.alignment)
      check(f.mime === 'application/pdf' || a.page === 1)
      await db.query('UPDATE land_files SET alignment=$3 WHERE society=$1 AND id=$2', [slug, id, a])
    }
    await db.query('UPDATE land_settings SET active_plan=$2 WHERE society=$1', [slug, id])
    return ctx.record(
      'Set plan',
      id,
      { id: s.active_plan, previous },
      { id, alignment: id ? b.alignment : null },
    )
  }
  if (op === 'location' || op === 'rename') {
    deny(r.configure || (can(actor, '06:Edit') && ctx.society.modules['06'] === 'Enabled'))
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    if (op === 'location') {
      const p = await ctx.property(b.id),
        next = locationValues(levels, b.location, p.location)
      check(!p.building_id, 'Edit a unit address in the property registry.')
      await writeLocation(db, slug, p, next, levels)
      return ctx.record('Edit address', p.id, p.location, next)
    }
    const i = levels.indexOf(b.level)
    check(i >= 0 && i < levels.length - 1 && b.parent && Object.keys(b.parent).length === i)
    for (const k of levels.slice(0, i)) check(typeof b.parent[k] === 'string')
    const rename = { level: b.level, old: line(b.old), name: line(b.name), parent: b.parent }
    const affected = await readdress(db, slug, levels, rename)
    check(affected > 0, 'No matching properties.')
    return ctx.record('Rename location', null, null, { ...rename, affected })
  }
  check(false, 'Unknown map operation.')
}
export async function land(pool, slug, surface, token, q = {}, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  if (!q.file && b?.op !== 'chunk') await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    if (!b) await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
    const ctx = await context(db, slug, surface, token, !!b)
    ctx.rights = rights(ctx)
    ctx.levels = ctx.society.rules.properties.levels
    ctx.rights.location =
      ctx.rights.edit &&
      (ctx.rights.configure || (can(ctx.actor, '06:Edit') && ctx.society.modules['06'] === 'Enabled'))
    ctx.rights.palette = ctx.actor.super && ctx.rights.edit
    if (q.file && !b) return filePart(ctx, q)
    const s = await one(db, 'SELECT * FROM land_settings WHERE society=$1' + (b ? ' FOR UPDATE' : ''), [
      slug,
    ])
    if (!b) return view(ctx, s)
    ctx.record = async (action, id, before, after) => {
      await db.query(
        'INSERT INTO land_changes(society,actor,action,target,before_data,after_data) VALUES($1,$2,$3,$4,$5,$6)',
        [slug, ctx.actor.login, action, id, before, after],
      )
      await db.query('UPDATE land_settings SET version=version+1 WHERE society=$1', [slug])
      return { ok: true, id }
    }
    return change(ctx, s, b)
  })
}

import { indexes } from '../registry/model.mjs'
import { addressOf, parseLocation, locationValues, withLevels } from '../land/location.mjs'
import { one, digest } from '../data.mjs'
import { check, line } from '../validation.mjs'
import { deny, generate, issue, rows, revoke, dateOnly, key, number } from './core.mjs'
import { can, retainKinds, entryKinds, serviceModules } from './policy.mjs'

export function nextMember(ctx) {
  const { prefix, next_number, digits, step } = ctx.settings
  let n = next_number
  while (n <= 999999999) {
    const value = prefix + String(n).padStart(digits, '0')
    if (!ctx.people.some((p) => p.login.toLowerCase() === value.toLowerCase())) return { value, n }
    n += step
  }
  check(false, 'Change the membership counter before continuing.')
}
export function preview(ctx) {
  try {
    return nextMember(ctx).value
  } catch {
    return 'Counter exhausted'
  }
}
function suffix(ctx, holder, kind) {
  const prefix = ctx.find(holder).login + (kind === 'renter' ? '-R' : '-')
  let i = 1,
    id
  do {
    id = prefix + String(i++).padStart(2, '0')
  } while (ctx.people.some((p) => p.login.toLowerCase() === id.toLowerCase()))
  return id
}
async function relabel(ctx, p, holder) {
  const next = suffix(ctx, holder, p.kind)
  await ctx.db.query('UPDATE access_people SET login=$1 WHERE id=$2', [next, p.id])
  p.login = next
}
function shares(ctx, b) {
  check(Array.isArray(b.shares) && b.shares.length, 'Register at least one owner.')
  const map = {}
  let total = 0
  for (const item of b.shares) {
    const person = ctx.find(item?.id)
    check(
      person.kind === 'owner' && person.status !== 'deceased' && !map[person.id],
      'Select distinct living owners.',
    )
    map[person.id] = number(item.share, 1, 10000)
    total += item.share
  }
  check(total === 10000 && map[key(b.holder)], 'Shares must total 100% and include the primary owner.')
  return map
}
export async function register(ctx, b) {
  const { db, slug, settings } = ctx
  if (b.op === 'numbers') {
    deny(ctx.actor.super)
    const prefix = b.prefix || ''
    check(
      typeof prefix === 'string' && /^[a-z0-9_-]{0,12}$/i.test(prefix),
      'Use at most 12 letters, digits, hyphens or underscores.',
    )
    await db.query('UPDATE access_settings SET prefix=$2,digits=$3,next_number=$4,step=$5 WHERE society=$1', [
      slug,
      prefix,
      number(b.digits, 1, 12),
      number(b.next_number, 1, 999999999),
      number(b.step, 1, 1000),
    ])
    return
  }
  ctx.office('Create')
  check(b.op !== 'owner', 'Submit a membership application and approve it before assigning properties.', 409)
  deny(ctx.society.modules['06'] === 'Enabled' && can(ctx.actor, '06:View') && can(ctx.actor, '06:Create'))
  const levels = ctx.society.rules.properties.levels
  const loc = locationValues(levels, b.location || parseLocation(line(b.address, 'Address', 150), {}, levels))
  const known = await rows(
    db,
    'SELECT registry_ref,address,location FROM access_properties WHERE society=$1',
    slug,
  )
  const match = indexes(known, levels).match({ location: loc, address: addressOf(loc, levels) })
  check(!match, 'Check the address. Possible duplicate of ' + match + '.', 409)
  await db.query('UPDATE land_settings SET version=version+1 WHERE society=$1', [slug])
  await db.query(
    'INSERT INTO access_properties(society,address,holder,shares,location,facts) VALUES($1,$2,$3,$4,$5,$6)',
    [slug, addressOf(loc, levels), b.holder, shares(ctx, b), loc, withLevels({}, loc, levels)],
  )
  await db.query("UPDATE access_people SET status='active' WHERE id=$1 AND status='inactive'", [b.holder])
}

async function refreshFamily(ctx, person) {
  const { db, slug } = ctx
  const live = await one(
    db,
    `SELECT p.holder FROM access_links l JOIN access_properties p ON p.id=l.property
  WHERE l.society=$1 AND l.person=$2 AND l.state='active' LIMIT 1`,
    [slug, person],
  )
  if (!live) {
    await db.query("UPDATE access_people SET status='inactive' WHERE id=$1 AND status='active'", [person])
    await revoke(db, person)
  }
}
// Invalidate pending and issued gate credentials in the same transaction as departure.
async function endPasses(ctx, property, person) {
  const { db, slug } = ctx
  await db.query(
    `WITH ended AS (
 UPDATE service_cases SET status='Revoked',closed_at=coalesce(closed_at,now()),revoked_at=now(),
 history=history||jsonb_build_array(jsonb_build_object('event','Property access ended','at',now(),'actor',$4::text))
 WHERE society=$1 AND property=$2 AND applicant=$3 AND module IN ('15','16','17')
 AND status IN ('Pending','Active','Inside')
 AND NOT EXISTS(SELECT 1 FROM resident_records r WHERE r.id=service_cases.id AND r.retained AND r.status='Confirmed')
 RETURNING id)
 UPDATE work_items SET resolved_at=now(),resolution='Property access ended' WHERE society=$1 AND resolved_at IS NULL AND case_id IN (SELECT id FROM ended)`,
    [slug, property, person, ctx.actor.login],
  )
  await db.query(
    "UPDATE resident_records SET status='Revoked' WHERE society=$1 AND property=$2 AND person=$3 AND status='Confirmed' AND id IN (SELECT id FROM service_cases WHERE society=$1 AND status='Revoked')",
    [slug, property, person],
  )
}
async function closeActivity(ctx, prop, p, keep = [], sale = false) {
  const { db, slug } = ctx
  const records = await rows(
    db,
    `SELECT *,due_at>now() AS future FROM resident_records WHERE society=$1 AND person=$2 AND property=$3
 AND status IN ('Open','Suspended','Confirmed','In progress')`,
    slug,
    p.id,
    prop.id,
  )
  for (const row of records) {
    let status = null
    if (
      retainKinds.includes(row.kind) &&
      !sale &&
      p.kind === 'family' &&
      (keep.includes(row.id) || row.retained)
    ) {
      await db.query('UPDATE resident_records SET retained=true WHERE id=$1', [row.id])
      continue
    }
    if (entryKinds.includes(row.kind)) status = retainKinds.includes(row.kind) ? 'Revoked' : 'Cancelled'
    if (['Maintenance', 'Complaint'].includes(row.kind) && !sale) status = 'Closed on departure'
    if (['Booking', 'Home visit'].includes(row.kind) && row.future) status = 'Cancelled'
    if (
      ['Maintenance', 'Complaint', 'Home visit'].includes(row.kind) &&
      row.status === 'In progress' &&
      !sale
    ) {
      await db.query("INSERT INTO work_items(society,module,title,snapshots) VALUES($1,'27',$2,$3)", [
        slug,
        'Supervisor review · ' + row.title,
        { record: row.id },
      ])
      status = 'Closed for review'
    }
    if (status) {
      const refund =
        row.kind === 'Booking' && row.paid ? Math.round((row.paid * (row.refund_percent || 0)) / 100) : null
      await db.query('UPDATE resident_records SET status=$2,refund_due=$3 WHERE id=$1', [
        row.id,
        status,
        refund,
      ])
    }
  }
  await endPasses(ctx, prop.id, p.id)
  if (p.kind === 'renter')
    await db.query(
      `UPDATE resident_records SET payer=$3 WHERE property=$1 AND payer=$2 AND kind='Bill' AND charge>paid`,
      [prop.id, p.id, prop.holder],
    )
}
async function endLink(ctx, prop, p, keep, sale = false) {
  const closed = await one(
    ctx.db,
    `UPDATE access_links SET state='ended',closed_at=now() WHERE property=$1 AND person=$2 AND state<>'ended' RETURNING id`,
    [prop.id, p.id],
  )
  check(closed, 'Access already ended.', 409)
  await closeActivity(ctx, prop, p, keep, sale)
  await refreshFamily(ctx, p.id)
}
// A verified case is supplied internally by the transfer workflow, never from request fields.
export async function transfer(ctx, b, verified = null) {
  if (verified) deny(ctx.code === '10' && !ctx.resident && ctx.rights.approve)
  else ctx.office('Edit')
  const { db, slug } = ctx
  if (b.op === 'death') {
    const p = ctx.find(b.id)
    check(p.kind === 'owner' && p.status !== 'deceased')
    check(
      !(await one(db, "SELECT 1 FROM memberships WHERE society=$1 AND owner_id=$2 AND type<>'Individual'", [
        slug,
        p.id,
      ])),
      'Only an individual can be marked deceased.',
    )
    await db.query("UPDATE access_people SET status='deceased' WHERE id=$1", [p.id])
    await revoke(db, p.id)
    await db.query(
      'UPDATE access_properties SET inheritance=true WHERE society=$1 AND holder=$2 AND retired_at IS NULL',
      [slug, p.id],
    )
    return
  }
  const prop = await ctx.property(b.property)
  if (b.op === 'departed') {
    check(prop.inheritance, 'Inheritance must be pending.')
    const p = ctx.find(b.id)
    check(p.kind === 'renter')
    const changed = await one(
      db,
      `UPDATE access_links SET state='vacated' WHERE person=$1 AND property=$2 AND state='active' RETURNING id`,
      [p.id, prop.id],
    )
    check(changed, 'No current tenancy.')
    await endPasses(ctx, prop.id, p.id)
    await db.query(
      `UPDATE resident_records SET status='Suspended' WHERE person=$1 AND property=$2 AND kind=ANY($3) AND status='Open'`,
      [p.id, prop.id, entryKinds],
    )
    return
  }
  if (!verified)
    deny(ctx.society.modules['07'] === 'Enabled' && can(ctx.actor, '07:View') && can(ctx.actor, '07:Edit'))
  const primary = b.mode === 'primary',
    sale = b.mode === 'sale'
  if (!verified)
    check(prop.inheritance ? b.mode === 'inheritance' : primary || sale, 'Select a valid handover type.')
  const map = verified?.shares ?? (primary ? prop.shares : shares(ctx, b))
  const incoming = ctx.find(b.holder)
  check(
    (verified || incoming.id !== prop.holder) && incoming.status !== 'deceased' && map[incoming.id],
    'Select another registered owner.',
  )
  if (sale) check(!map[prop.holder], 'Remove the seller from a complete sale.')
  const next = { holder: incoming.id, shares: map }
  await db.query(
    `INSERT INTO access_transfers(society,property,event,original,resulting) VALUES($1,$2,$3,$4,$5)`,
    [slug, prop.id, b.mode, { holder: prop.holder, shares: prop.shares }, next],
  )
  await db.query('UPDATE access_properties SET holder=$1,shares=$2,inheritance=false WHERE id=$3', [
    incoming.id,
    map,
    prop.id,
  ])
  if (primary && !sale && incoming.id !== prop.holder) {
    await db.query(
      `UPDATE resident_records SET person=$1 WHERE society=$2 AND property=$3
       AND kind IN ('Complaint','Maintenance') AND status IN ('Open','In progress') AND person=$4`,
      [incoming.id, slug, prop.id, prop.holder],
    )
  }
  await db.query(
    'UPDATE ownership_nominees SET ended_at=now() WHERE society=$1 AND property=$2 AND ended_at IS NULL AND NOT (member=ANY($3::uuid[]))',
    [slug, prop.id, Object.keys(map)],
  )
  if (incoming.id === prop.holder) return
  const linked = await rows(
    db,
    "SELECT person FROM access_links WHERE property=$1 AND state<>'ended'",
    prop.id,
  )
  for (const l of linked) {
    const p = ctx.find(l.person)
    if (p.kind === 'renter') await relabel(ctx, p, incoming.id)
    else if (sale) await endLink(ctx, prop, p, [], true)
    else {
      await db.query(
        "UPDATE access_links SET state='confirm' WHERE person=$1 AND property=$2 AND state<>'ended'",
        [p.id, prop.id],
      )
      await refreshFamily(ctx, p.id)
    }
  }
  await db.query("UPDATE access_people SET status='active' WHERE id=$1 AND status='inactive'", [incoming.id])
  await db.query(
    "UPDATE resident_records SET payer=$1 WHERE property=$2 AND payer=$3 AND kind='Bill' AND charge>paid",
    [incoming.id, prop.id, prop.holder],
  )
  if (sale) await closeActivity(ctx, prop, ctx.find(prop.holder), [], true)
  else await endPasses(ctx, prop.id, prop.holder)
  const other = await one(db, 'SELECT id FROM access_properties WHERE holder=$1 AND retired_at IS NULL', [
    prop.holder,
  ])
  if (!other) {
    await db.query("UPDATE access_people SET status='inactive' WHERE id=$1 AND status='active'", [
      prop.holder,
    ])
    await revoke(db, prop.holder)
  }
}

export async function household(ctx, b) {
  deny(ctx.society.modules[['renter', 'terminate'].includes(b.op) ? '14' : '13'] === 'Enabled')
  const { actor, db, slug } = ctx
  deny(actor.kind === 'owner')
  const properties = await rows(
    db,
    'SELECT * FROM access_properties WHERE society=$1 AND holder=$2 AND retired_at IS NULL AND NOT inheritance',
    slug,
    actor.id,
  )
  const owns = (id) => properties.find((p) => p.id === id)
  if (b.op === 'family' || b.op === 'assign') {
    check(Array.isArray(b.ids) && b.ids.length <= properties.length && new Set(b.ids).size === b.ids.length)
    deny(b.ids.every((id) => owns(id)))
    if (b.op === 'family') check(b.ids.length, 'Select at least one property.')
    let p, secret
    if (b.op === 'assign') {
      p = ctx.find(b.id)
      const links = await rows(
        db,
        `SELECT property FROM access_links WHERE person=$1 AND state='active'`,
        p.id,
      )
      deny(p.kind === 'family' && links.some((l) => owns(l.property)))
      for (const id of b.ids)
        if (!links.some((l) => l.property === id)) {
          const existing = await one(
            db,
            "SELECT 1 FROM access_links WHERE property=$1 AND person=$2 AND state='confirm'",
            [id, p.id],
          )
          check(!existing, 'Confirm pending access first.')
          await db.query('INSERT INTO access_links(society,property,person) VALUES($1,$2,$3)', [
            slug,
            id,
            p.id,
          ])
        }
      for (const l of links)
        if (owns(l.property) && !b.ids.includes(l.property)) {
          check(Array.isArray(b.keep), 'Select which registrations to retain.')
          await endLink(ctx, owns(l.property), p, b.keep)
        }
      return
    }
    secret = generate()
    const login = suffix(ctx, actor.id, 'family')
    p = await one(
      db,
      `INSERT INTO access_people(society,kind,full_name,login,digest) VALUES($1,'family',$2,$3,$4) RETURNING id`,
      [slug, line(b.name, 'Full name'), login, await digest(secret)],
    )
    for (const id of b.ids)
      await db.query('INSERT INTO access_links(society,property,person) VALUES($1,$2,$3)', [slug, id, p.id])
    return { login, secret }
  }
  const prop = owns(b.property)
  deny(prop)
  if (b.op === 'renter') {
    const portion = b.portion ? line(b.portion, 'Portion', 60) : null
    const clash = await one(
      db,
      `SELECT l.id FROM access_links l JOIN access_people p ON p.id=l.person
   WHERE l.property=$1 AND p.kind='renter' AND l.state<>'ended' AND ($2::text IS NULL OR l.portion IS NULL OR lower(l.portion)=lower($2))`,
      [prop.id, portion],
    )
    check(!clash, 'An active tenancy already covers this space.', 409)
    const starts = dateOnly(b.starts),
      ends = b.ends ? dateOnly(b.ends) : null
    check(!ends || ends >= starts, 'End date must follow the start date.')
    let file = null
    if (b.agreement) {
      check(typeof b.agreement === 'string' && b.agreement.length < 2900000, 'Use a PDF up to 2 MB.')
      file = Buffer.from(b.agreement, 'base64')
      check(file.length <= 2097152 && file.subarray(0, 5).toString() === '%PDF-', 'Select a PDF agreement.')
    }
    const secret = generate(),
      login = suffix(ctx, actor.id, 'renter')
    const p = await one(
      db,
      `INSERT INTO access_people(society,kind,full_name,login,digest) VALUES($1,'renter',$2,$3,$4) RETURNING id`,
      [slug, line(b.name, 'Full name'), login, await digest(secret)],
    )
    await db.query(
      'INSERT INTO access_links(society,property,person,portion,starts,ends,agreement) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [slug, prop.id, p.id, portion, starts, ends, file],
    )
    return { login, secret }
  }
  const p = ctx.find(b.id)
  if (b.op === 'terminate') {
    deny(p.kind === 'renter')
    await endLink(ctx, prop, p, [])
    return
  }
  deny(p.kind === 'family')
  const result = await one(
    db,
    "UPDATE access_links SET state='active' WHERE person=$1 AND property=$2 AND state='confirm' RETURNING id",
    [p.id, prop.id],
  )
  check(result, 'No confirmation pending.')
  await db.query("UPDATE access_people SET status='active' WHERE id=$1 AND status='inactive'", [p.id])
  await relabel(ctx, p, actor.id)
  return { login: p.login }
}

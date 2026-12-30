import { identifier } from '../membership/identity.mjs'
import { transaction, one } from '../data.mjs'
import { context, finishDepartures, key, rows, deny, number, dateOnly, revoke } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { check, line } from '../validation.mjs'
import { today } from '../org/model.mjs'
import { classify } from '../dashboard/metrics.mjs'
import { addressOf, locationValues, shownLocation, writeLocation } from '../land/location.mjs'
import { make, reference, insert, record, preview, sameOwners, validateDistinct } from './model.mjs'
import { recordClass, normalize } from './options.mjs'

function rights(ctx) {
  const { actor, society } = ctx
  const allowed = (code, action = 'View') =>
    society.modules[code] === 'Enabled' && can(actor, code + ':View') && can(actor, code + ':' + action)
  deny(allowed('06'))
  const accounts = ctx.residents && allowed('02'),
    owners = accounts || allowed('07')
  const create = owners && allowed('06', 'Create'),
    edit = allowed('06', 'Edit')
  return {
    accounts,
    membership: allowed('07'),
    bookings: allowed('08'),
    possession: allowed('09', 'Create'),
    transferCase: allowed('10', 'Create') && allowed('07'),
    caseCodes: ['09', '10', '11', '12', '15', '16', '17'].filter((k) => allowed(k)),
    owners,
    create,
    edit,
    approve: allowed('06', 'Approve'),
    building: allowed('06', 'Create'),
    restructure: create && edit && allowed('06', 'Approve'),
    billing: allowed('20'),
    charge: owners && allowed('20', 'Create'),
    leases: allowed('14'),
    map: allowed('05'),
    draw: allowed('05', 'Create'),
    parcels: allowed('05') && can(actor, 'View land records'),
    export: allowed('06', 'Export'),
  }
}
async function listing(ctx) {
  const { db, slug, rules, rights: r, props, buildings } = ctx
  const members = r.owners
    ? ctx.people
        .filter((p) => p.kind === 'owner')
        .map(({ id, login, name, status }) => ({ id, login, name, status }))
    : []
  const leases = r.leases
    ? await rows(
        db,
        `SELECT l.property,l.person,l.portion,l.starts::text,l.ends::text,l.state FROM access_links l WHERE l.society=$1 AND l.starts IS NOT NULL AND l.state IN ('active','vacated')`,
        slug,
      )
    : []
  const byLease = new Map(),
    people = new Map(ctx.people.map((p) => [p.id, p]))
  for (const l of leases) {
    if (!byLease.has(l.property)) byLease.set(l.property, [])
    byLease.get(l.property).push({ ...l, name: people.get(l.person)?.name })
  }
  const shapes = new Map(
    (r.map
      ? await rows(
          db,
          'SELECT id,property FROM land_features WHERE society=$1 AND NOT archived AND property IS NOT NULL',
          slug,
        )
      : []
    ).map((f) => [f.property, f.id]),
  )
  const bills = new Map(
    (r.billing
      ? await rows(
          db,
          `SELECT property,sum(charge-paid) AS balance FROM resident_records WHERE society=$1 AND kind='Bill' GROUP BY property`,
          slug,
        )
      : []
    ).map((b) => [b.property, Number(b.balance)]),
  )
  const changes = await rows(
    db,
    `SELECT id,event,reason,recorded_at,inputs,outputs FROM registry_events WHERE society=$1 AND event IN ('Subdivision','Amalgamation') ORDER BY id DESC`,
    slug,
  )
  const show = (p) => shownLocation(rules.levels, p.location)
  const items = props.map((p) => {
    const f = p.facts,
      status = classify(p).status
    return {
      id: p.id,
      reference: p.registry_ref,
      kind: recordClass(p),
      address: p.address,
      location: show(p),
      type: f.type,
      size: f.size,
      status,
      portions: f.portions,
      occupied: f.occupied,
      confirmed: !!f.confirmed,
      certificate: !!f.certificate,
      construction: !!f.building,
      building: p.building_id,
      unit: p.unit_label,
      floor: p.floor_label,
      retired: p.retired_at,
      ...(r.owners ? { holder: p.holder, shares: p.shares, inheritance: p.inheritance } : {}),
      ...(r.leases ? { leases: byLease.get(p.id) || [] } : {}),
      ...(r.billing ? { balance: bills.get(p.id) || 0 } : {}),
      shape: shapes.get(p.id),
    }
  })
  return {
    version: ctx.settings.version,
    rules,
    rights: r,
    items,
    members,
    changes,
    buildings: buildings.map((b) => ({
      ...b,
      location: show(b),
      address: addressOf(b.location, rules.levels),
    })),
    day: today(),
  }
}
async function details(ctx, id) {
  const { db, slug, rights: r } = ctx
  check(
    ctx.props.some((p) => p.id === key(id)),
    'Property not found.',
    404,
  )
  const bills = r.billing
    ? await rows(
        db,
        `SELECT id,title,issued_on::text AS issued,(due_at AT TIME ZONE 'Asia/Karachi')::date::text AS due,charge,paid,portion FROM resident_records WHERE society=$1 AND property=$2 AND kind='Bill' ORDER BY issued_on DESC,id`,
        slug,
        id,
      )
    : []
  const parcels = r.parcels
    ? await rows(
        db,
        `SELECT p.id,p.mouza,p.khasra,p.khewat FROM land_parcels p JOIN land_links l ON p.society=l.society AND p.id=l.parcel WHERE p.society=$1 AND l.property=$2`,
        slug,
        id,
      )
    : []
  const log = await rows(
    db,
    `SELECT event,reason,recorded_at FROM registry_events WHERE society=$1 AND ($2=ANY(inputs) OR $2=ANY(outputs)) ORDER BY id DESC`,
    slug,
    id,
  )
  if (r.owners)
    log.push(
      ...(await rows(
        db,
        'SELECT event,at AS recorded_at FROM access_transfers WHERE society=$1 AND property=$2',
        slug,
        id,
      )),
    )
  log.sort((a, b) => new Date(b.recorded_at) - new Date(a.recorded_at))
  const allotment = r.bookings
    ? await db.prisma.booking_allotments.findUnique({
        where: { society_property: { society: slug, property: id } },
        select: { booking_files: { select: { id: true, reference: true } } },
      })
    : null
  const applications = await db.prisma.service_cases.findMany({
    where: { society: slug, property: id, module: { in: r.caseCodes } },
    select: {
      module: true,
      id: true,
      reference: true,
      status: true,
      closed_at: true,
      issued: true,
      expires: true,
    },
    orderBy: { created_at: 'desc' },
  })
  return { bills, parcels, log, booking: allotment?.booking_files ?? null, applications }
}
async function building(ctx, b) {
  const { db, slug, rights: r, rules } = ctx
  const old = b.id ? ctx.buildings.find((x) => x.id === key(b.id)) : null
  deny(b.id ? r.edit : r.building)
  if (b.id) check(old, 'Building not found.', 404)
  const name = line(b.name, 'Building name', 45),
    ref = reference(b.reference)
  const loc = locationValues(rules.levels, { ...b.location, Property: name }, old?.location)
  const addr = normalize(addressOf(loc, rules.levels))
  check(
    !ctx.buildings.some(
      (x) =>
        x.id !== old?.id &&
        (normalize(x.reference) === normalize(ref) ||
          normalize(addressOf(x.location, rules.levels)) === addr),
    ),
    'This building reference or address is already registered.',
    409,
  )
  const result = old
    ? await one(
        db,
        'UPDATE registry_buildings SET name=$2,reference=$3,location=$4 WHERE society=$1 AND id=$5 RETURNING id',
        [slug, name, ref, loc, b.id],
      )
    : await one(
        db,
        'INSERT INTO registry_buildings(society,name,reference,location) VALUES($1,$2,$3,$4) RETURNING id',
        [slug, name, ref, loc],
      )
  const affected = old ? ctx.props.filter((p) => p.building_id === old.id && !p.retired_at) : []
  for (const p of affected) {
    const location = locationValues(rules.levels, { Property: name + ' · ' + p.unit_label }, loc)
    await writeLocation(db, slug, p, location, rules.levels)
  }
  await record(
    ctx,
    old ? 'Building updated' : 'Building created',
    affected.map((p) => p.id),
    [],
    ref,
    { before: old, after: { name, ref, loc } },
  )
  return { building: result.id }
}
async function property(ctx, b) {
  const { db, slug, rights: r } = ctx
  deny(b.id ? r.edit : r.create)
  const old = b.id ? await ctx.property(b.id) : null
  const p = make(ctx, b, old)
  validateDistinct(ctx, [p], old?.id)
  if (old) {
    check(
      !old.building_id || p.building_id === old.building_id,
      'A registered unit must stay with its parent building.',
    )
    await db.query(
      `UPDATE access_properties SET registry_ref=$3,registry_class=$4,address=$5,location=$6,facts=$7,building_id=$8,unit_label=$9,floor_label=$10 WHERE society=$1 AND id=$2`,
      [
        slug,
        p.id,
        p.registry_ref,
        p.registry_class,
        p.address,
        p.location,
        p.facts,
        p.building_id,
        p.unit_label,
        p.floor_label,
      ],
    )
  } else await insert(ctx, [p])
  await record(
    ctx,
    old ? 'Property updated' : 'Property registered',
    old ? [old.id] : [],
    [p.id],
    p.registry_ref,
    { before: old, after: p },
  )
  return { id: p.id }
}
async function occupancy(ctx, b) {
  deny(ctx.rights.edit)
  const p = await ctx.property(b.id)
  const f = p.facts
  check(['Vacant', 'Under construction', 'Completed'].includes(b.stage))
  if ((b.stage === 'Completed' && !f.confirmed && !f.certificate) || (b.stage !== 'Completed' && f.confirmed))
    deny(ctx.rights.approve)
  check(!f.certificate || b.stage === 'Completed', 'This property has a completion certificate.')
  const portions = number(b.portions, 1, 100000)
  const occupied = b.occupied == null ? null : number(b.occupied, 0, portions)
  check(!occupied || b.stage !== 'Vacant', 'Vacant plots cannot have occupied portions.')
  const next = {
    ...f,
    portions,
    occupied,
    building: b.stage === 'Under construction',
    confirmed: b.stage === 'Completed' && (!f.certificate || !!f.confirmed),
  }
  await ctx.db.query('UPDATE access_properties SET facts=$3 WHERE society=$1 AND id=$2', [
    ctx.slug,
    p.id,
    next,
  ])
  await record(ctx, 'Occupancy updated', [p.id], [], '', { before: f, after: next })
  return { id: p.id }
}
async function charge(ctx, b) {
  deny(ctx.rights.charge)
  const p = await ctx.property(b.id)
  let payer = p.holder,
    portion = null
  if (b.renter) {
    deny(ctx.rights.leases)
    const link = await one(
      ctx.db,
      `SELECT l.person,l.portion FROM access_links l JOIN access_people a ON a.id=l.person AND a.society=l.society WHERE l.society=$1 AND l.property=$2 AND l.person=$3 AND l.state='active' AND a.kind='renter'`,
      [ctx.slug, p.id, key(b.renter)],
    )
    check(link, 'Choose an active renter for this property.')
    payer = link.person
    portion = link.portion
  }
  const due = dateOnly(b.due)
  check(due >= today(), 'Choose today or a future due date.')
  const bill = await one(
    ctx.db,
    `INSERT INTO resident_records(society,property,person,kind,title,principal,penalty,waived_penalty,charge,payer,portion,due_at)
 VALUES($1,$2,$3,'Bill',$4,$5,0,0,$5,$3,$6,($7::date+time '23:59:59') AT TIME ZONE 'Asia/Karachi') RETURNING id`,
    [
      ctx.slug,
      p.id,
      payer,
      line(b.title, 'Charge', 120),
      number(b.amount, 1, 2147483647),
      portion,
      due,
    ],
  )
  return { id: p.id, bill: bill.id }
}

async function restructure(ctx, b) {
  const { db, slug } = ctx
  deny(ctx.rights.restructure)
  const split = b.op === 'split',
    event = split ? 'Subdivision' : 'Amalgamation'
  check(
    Array.isArray(b.sources) &&
      Array.isArray(b.results) &&
      new Set(b.sources).size === b.sources.length &&
      (split
        ? b.sources.length === 1 && b.results.length >= 2
        : b.sources.length >= 2 && b.results.length === 1) &&
      b.results.length <= 50 &&
      b.sources.length <= 50,
    'Select distinct source properties and the required results.',
  )
  const sources = b.sources.map((id) => ctx.props.find((p) => p.id === key(id) && !p.retired_at))
  check(sources.every(Boolean), 'Only current properties in this society can be changed.', 409)
  check(
    !(await ctx.db.prisma.service_cases.findFirst({
      where: { society: ctx.slug, property: { in: sources.map((p) => p.id) }, closed_at: null },
    })),
    'Complete open property applications before restructuring.',
    409,
  )
  check(!sources.some((p) => p.inheritance), 'Complete the pending inheritance first.', 409)
  check(
    sources.every((p) => p.building_id === sources[0].building_id),
    'Units must share the same building.',
  )
  const inUse = await one(
    db,
    `SELECT
 EXISTS(SELECT 1 FROM access_links WHERE society=$1 AND property=ANY($2::uuid[]) AND state<>'ended') AS linked,
 EXISTS(SELECT 1 FROM resident_records WHERE society=$1 AND property=ANY($2::uuid[]) AND ((kind='Bill' AND paid<charge) OR (kind<>'Bill' AND status IN ('Open','In progress','Confirmed')))) AS pending,
 EXISTS(SELECT 1 FROM access_payments a JOIN resident_records r ON a.bill=r.id WHERE a.society=$1 AND r.property=ANY($2::uuid[]) AND a.status='Pending') AS payment`,
    [slug, b.sources],
  )
  check(
    !inUse.linked,
    'End active tenancies and resolve household access before retiring the source properties.',
    409,
  )
  check(
    !inUse.pending && !inUse.payment,
    'Clear outstanding charges, payments and open requests on the original properties first.',
    409,
  )
  const reason = line(b.reason, 'Approval reference', 150)
  const fixed = sources.every((s) => sameOwners(s, sources[0])) ? sources[0] : null
  const results = b.results.map((d) => make(ctx, d, null, fixed))
  for (const p of results) {
    check(p.building_id === sources[0].building_id, 'A resulting unit must stay within its building.')
    if (!fixed) {
      const owners = new Set(sources.flatMap((s) => Object.keys(s.shares)))
      check(
        owners.size === Object.keys(p.shares).length && Object.keys(p.shares).every((id) => owners.has(id)),
        'Allocate the new shares among all current owners. Process ownership transfers separately.',
      )
    }
  }
  validateDistinct(ctx, results)
  await insert(ctx, results)
  const outputs = results.map((p) => p.id)
  await db.query('UPDATE access_properties SET retired_at=now() WHERE society=$1 AND id=ANY($2::uuid[])', [
    slug,
    b.sources,
  ])
  await db.query(
    'UPDATE ownership_nominees SET ended_at=now() WHERE society=$1 AND property=ANY($2::uuid[]) AND ended_at IS NULL',
    [slug, b.sources],
  )
  // Preserve historic drawings and land links. New boundaries must be surveyed or drawn separately.
  await db.query('UPDATE land_features SET archived=true WHERE society=$1 AND property=ANY($2::uuid[])', [
    slug,
    b.sources,
  ])
  await db.query(
    `INSERT INTO land_links(society,parcel,property)
 SELECT DISTINCT l.society,l.parcel,u.id FROM land_links l CROSS JOIN unnest($3::uuid[]) u(id)
 WHERE l.society=$1 AND l.property=ANY($2::uuid[]) ON CONFLICT DO NOTHING`,
    [slug, b.sources, outputs],
  )
  for (const holder of new Set(sources.map((s) => s.holder))) {
    if (
      !(await one(
        db,
        'SELECT id FROM access_properties WHERE society=$1 AND holder=$2 AND retired_at IS NULL',
        [slug, holder],
      ))
    ) {
      await db.query(
        "UPDATE access_people SET status='inactive' WHERE society=$1 AND id=$2 AND status='active'",
        [slug, holder],
      )
      await revoke(db, holder)
    }
  }
  await record(ctx, event, b.sources, outputs, reason, { sources, results })
  return { id: outputs[0], outputs }
}
export async function registry(pool, slug, surface, token, q = {}, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const write = !!b && b.op !== 'preview'
    if (!write) await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
    const ctx = await context(db, slug, surface, token, write)
    ctx.rights = rights(ctx)
    ctx.rules = ctx.society.rules.properties
    ctx.props = await rows(
      db,
      'SELECT * FROM access_properties WHERE society=$1 ORDER BY registered_at DESC,registry_ref',
      slug,
    )
    ctx.buildings = await rows(db, 'SELECT * FROM registry_buildings WHERE society=$1 ORDER BY name', slug)
    if (!b) return q.item ? details(ctx, q.item) : listing(ctx)
    check(b.version === ctx.settings.version, 'Records changed. Refresh before submitting again.', 409)
    let result
    switch (b.op) {
      case 'preview':
      case 'import': {
        deny(ctx.rights.create)
        const approved = await rows(
          db,
          `SELECT owner_id,id_type AS "idType",identity FROM memberships WHERE society=$1 AND status='Approved'`,
          slug,
        )
        ctx.approved = new Map(approved.map((m) => [m.owner_id, m.identity ? identifier(m) : null]))
        const results = preview(ctx, b.rows)
        const ready = results.filter((r) => r.status === 'Ready')
        if (!write) return { rows: results.map(({ record, ...r }) => r) }
        check(
          ready.length &&
            Array.isArray(b.confirmed) &&
            ready.length === b.confirmed.length &&
            ready.every((r, i) => r.row === b.confirmed[i]),
          'The import has changed. Preview the sheet again.',
          409,
        )
        const items = ready.map((r) => r.record)
        validateDistinct(ctx, items)
        await insert(ctx, items)
        await record(
          ctx,
          'Excel import',
          [],
          items.map((p) => p.id),
          items.length + ' registered',
        )
        result = { count: items.length }
        break
      }
      case 'building':
        result = await building(ctx, b)
        break
      case 'property':
        result = await property(ctx, b)
        break
      case 'occupancy':
        result = await occupancy(ctx, b)
        break
      case 'charge':
        result = await charge(ctx, b)
        break
      case 'split':
      case 'merge':
        result = await restructure(ctx, b)
        break
      default:
        check(false, 'Unknown registry operation.')
    }
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    await db.query('UPDATE land_settings SET version=version+1 WHERE society=$1', [slug])
    return result
  })
}

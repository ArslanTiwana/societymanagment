import { document, identifier } from '../membership/identity.mjs'
import { randomUUID } from 'node:crypto'
import { check, line, Invalid } from '../validation.mjs'
import { number, key } from '../access/core.mjs'
import { locationValues, addressOf, withLevels } from '../land/location.mjs'
import { classesFor, columns, importLimit, unitTypes, normalize } from './options.mjs'

export function reference(value) {
  const ref = line(value, 'Reference', 48)
  check(/^[a-zA-Z0-9][a-zA-Z0-9 ._/-]*$/.test(ref), 'Use a reference starting with a letter or number.')
  return ref
}
export function sameOwners(x, y) {
  return (
    x.holder === y.holder &&
    Object.keys(x.shares).length === Object.keys(y.shares).length &&
    Object.entries(x.shares).every(([k, v]) => v === y.shares[k])
  )
}
function ownership(ctx, d) {
  const selected = ctx.find(key(d.holder))
  const shares = {}
  const entries = d.shares || [{ id: selected.id, share: 10000 }]
  check(Array.isArray(entries) && entries.length > 0, 'Choose an owner.')
  for (const e of entries) {
    const p = ctx.find(key(e?.id))
    check(p.kind === 'owner' && p.status !== 'deceased' && !shares[p.id], 'Select distinct living owners.')
    shares[p.id] = number(e.share, 1, 10000)
  }
  check(
    shares[selected.id] && Object.values(shares).reduce((a, b) => a + b, 0) === 10000,
    'Include the primary owner and allocate exactly 100%.',
  )
  return { holder: selected.id, shares }
}
function address(ctx, d, old) {
  const { levels } = ctx.rules
  const building = d.building ? ctx.buildings.find((b) => b.id === key(d.building)) : null
  check(!d.building || building, 'Choose an existing building in this society.')
  const unit = building ? line(d.location?.Property, 'Unit number', 52) : null
  if (building) {
    check(
      unitTypes.includes(d.kind) ||
        (ctx.rules.classes.includes(d.kind) && !['Plot', 'House'].includes(d.kind)),
      'Select a unit class for this building.',
    )
    for (const [k, value] of Object.entries(d.location || {}))
      if (k !== 'Property') {
        check(
          levels.includes(k) && (!value || value === building.location[k]),
          'Unit address must match the parent building.',
        )
      }
  } else {
    check(!d.floor, 'A floor requires a building.')
    check(!['Flat', 'Apartment', 'Portion'].includes(d.kind), 'Select the parent building first.')
  }
  const loc = building ? { ...building.location, Property: building.name + ' · ' + unit } : d.location
  const visible = Object.fromEntries(
    levels.filter((k) => Object.hasOwn(loc || {}, k)).map((k) => [k, loc[k]]),
  )
  if (!building)
    check(
      loc && Object.keys(loc).every((k) => levels.includes(k)),
      'Address levels do not match this society.',
    )
  const location = locationValues(levels, visible, building?.location || old?.location)
  return {
    location,
    address: addressOf(location, levels),
    building_id: building?.id || null,
    unit_label: unit,
    floor_label: d.floor ? line(d.floor, 'Floor', 40) : null,
  }
}
export function make(ctx, d, old = null, fixed = null) {
  check(d && typeof d === 'object')
  const data = address(ctx, d, old)
  check(
    classesFor(ctx.rules).includes(d.kind) || (old && d.kind === old.registry_class),
    'Choose a valid property class.',
  )
  check(
    ctx.rules.categories.includes(d.type) || (old && d.type === old.facts.type && d.type),
    'Choose a category configured for this society.',
  )
  const size = line(d.size, 'Size', 60)
  const facts = withLevels({ ...old?.facts, type: d.type, size }, data.location, ctx.rules.levels)
  if (!old) Object.assign(facts, { portions: 1, occupied: null })
  const owners = old || fixed || ownership(ctx, d)
  return {
    id: old?.id || randomUUID(),
    registry_ref: reference(d.reference),
    registry_class: d.kind,
    ...data,
    holder: owners.holder,
    shares: owners.shares,
    facts,
  }
}
const withoutStreet = (levels, location) =>
  levels
    .filter((k) => k !== 'Street')
    .map((k) => normalize(location[k]))
    .join('|')
export function indexes(records, levels) {
  const refs = new Map(),
    addresses = new Map(),
    units = new Map(),
    similar = new Map(),
    allStreets = new Map()
  const approximate = (p) => withoutStreet(levels, p.location)
  const add = (p, tag = p.registry_ref) => {
    refs.set(normalize(p.registry_ref), tag)
    addresses.set(normalize(p.address), tag)
    if (p.building_id) units.set(p.building_id + '|' + normalize(p.unit_label), tag)
    allStreets.set(approximate(p), tag)
    if (!p.location.Street) similar.set(approximate(p), tag)
  }
  records.forEach((p) => add(p))
  return {
    add,
    match(p) {
      const same =
        refs.get(normalize(p.registry_ref)) ||
        addresses.get(normalize(p.address)) ||
        (p.building_id && units.get(p.building_id + '|' + normalize(p.unit_label)))
      return same || similar.get(approximate(p)) || (!p.location.Street && allStreets.get(approximate(p)))
    },
  }
}
export function validateDistinct(ctx, items, exclude) {
  const ix = indexes(
    ctx.props.filter((p) => p.id !== exclude),
    ctx.rules.levels,
  )
  for (const p of items) {
    const match = ix.match(p)
    check(!match, 'Check the reference and address. Possible duplicate of ' + match + '.', 409)
    ix.add(p)
  }
}
export function preview(ctx, values) {
  const { levels } = ctx.rules
  check(
    Array.isArray(values) && values.length >= 2 && values.length <= importLimit + 1,
    'Use the template with 1–3,000 data rows.',
  )
  const head = values[0]
  const headers = columns(levels, ctx.rights.membership && head?.length === columns(levels, true).length)
  check(
    Array.isArray(head) &&
      head.length === headers.length &&
      headers.every((v, i) => v === String(head[i] ?? '').trim()),
    'The columns do not match this society. Download a fresh template and keep the headings in order.',
  )
  const ix = indexes(ctx.props, levels),
    members = new Map(
      ctx.people
        .filter((p) => p.kind === 'owner' && p.status !== 'deceased')
        .map((p) => [p.login.toLowerCase(), p.id]),
    )
  const buildings = new Map(ctx.buildings.map((b) => [b.reference.toLowerCase(), b.id]))
  const seen = new Map(),
    nearby = new Map()
  const results = []
  function note(k, r) {
    const prev = seen.get(k)
    if (prev) {
      for (const [a, b] of [
        [prev, r],
        [r, prev],
      ])
        if (a.status !== 'Error') {
          a.status = 'Duplicate'
          a.message = 'Matches row ' + b.row + ' in this file.'
        }
    } else seen.set(k, r)
  }
  for (const [i, row] of values.slice(1).entries()) {
    check(Array.isArray(row), 'Each data row must be a list of values.')
    if (!row.some((x) => String(x ?? '').trim())) continue
    const r = { row: i + 2, status: 'Ready', message: 'Ready to register' }
    results.push(r)
    try {
      check(
        row.length <= headers.length &&
          row.every((v) => v == null || typeof v === 'string' || Number.isFinite(v)),
        'Check the number and type of cells.',
      )
      const [ref, kind, type, size, login, code, floor, ...cells] = headers.map((_, j) =>
        String(row[j] ?? '').trim(),
      )
      r.reference = ref.slice(0, 48)
      if (normalize(ref)) note('ref:' + normalize(ref), r)
      const holder = members.get(login.toLowerCase()),
        building = buildings.get(code.toLowerCase())
      check(!code || building, 'Unknown building reference.')
      const d = {
        reference: ref,
        kind,
        type,
        size,
        floor,
        building,
        location: Object.fromEntries(levels.map((l, j) => [l, cells[j]])),
      }
      const loc = address(ctx, d)
      r.address = loc.address
      note('address:' + normalize(loc.address), r)
      if (levels.includes('Street')) {
        const area = withoutStreet(levels, loc.location)
        if (!nearby.has(area)) nearby.set(area, { rows: [], unknown: null })
        const group = nearby.get(area)
        group.rows.push(r)
        if (!loc.location.Street) group.unknown = r
      }
      check(holder && ctx.approved.has(holder), 'Enter an approved owner membership number.')
      const [docType, number] = cells.slice(levels.length)
      if (docType || number) {
        const supplied = document(docType, number, docType === 'Registration')
        check(
          ctx.approved.get(holder) === identifier(supplied),
          'Owner identity does not match this membership. Review the membership before importing.',
        )
      }
      r.record = make(ctx, { ...d, holder })
      const existing = ix.match(r.record)
      if (existing) {
        r.status = 'Duplicate'
        r.message = 'Check existing property ' + existing + '.'
      }
    } catch (e) {
      if (!(e instanceof Invalid)) throw e
      r.status = 'Error'
      r.message = e.message
    }
  }
  // A blank street may refer to any matching plot in that block, regardless of row order.
  for (const { rows, unknown } of nearby.values()) {
    if (!unknown || rows.length < 2) continue
    for (const row of rows)
      if (row.status === 'Ready') {
        row.status = 'Duplicate'
        row.message =
          'Possible duplicate near row ' +
          (unknown === row ? rows.find((r) => r !== row) : unknown).row +
          '. Check the street.'
      }
  }
  check(results.length, 'The sheet has no property rows.')
  return results
}
export async function insert(ctx, items) {
  await ctx.db.query(
    `INSERT INTO access_properties(id,society,registry_ref,registry_class,address,location,holder,shares,facts,building_id,unit_label,floor_label)
 SELECT id,$1,registry_ref,registry_class,address,location,holder,shares,facts,building_id,unit_label,floor_label FROM jsonb_to_recordset($2)
 AS x(id uuid,registry_ref text,registry_class text,address text,location jsonb,holder uuid,shares jsonb,facts jsonb,building_id uuid,unit_label text,floor_label text)`,
    [ctx.slug, JSON.stringify(items)],
  )
  await ctx.db.query(
    "UPDATE access_people SET status='active' WHERE society=$1 AND id=ANY($2::uuid[]) AND status='inactive'",
    [ctx.slug, [...new Set(items.map((p) => p.holder))]],
  )
}
export async function record(ctx, event, inputs, outputs, reason = '', snapshot = {}) {
  await ctx.db.query(
    'INSERT INTO registry_events(society,event,actor,inputs,outputs,reason,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [ctx.slug, event, ctx.actor.login, inputs, outputs, reason, snapshot],
  )
}

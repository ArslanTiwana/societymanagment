import { check, line } from '../validation.mjs'
import { rows } from '../access/core.mjs'
import { levels } from './options.mjs'
export function hierarchy(input) {
  check(
    Array.isArray(input) && input.length > 0 && input.length <= 10 && input.at(-1) === 'Property',
    'End the hierarchy with Property.',
  )
  check(
    input.every(
      (v) =>
        typeof v === 'string' &&
        /^[A-Z][A-Za-z0-9 -]{0,29}$/.test(v) &&
        !['Constructor', 'Prototype'].includes(v),
    ) && new Set(input.map((v) => v.toLowerCase())).size === input.length,
    'Enter distinct address levels starting with a capital letter.',
  )
  return input
}
export const addressOf = (values, order) =>
  order
    .map((l) => values[l] && (l === 'Property' ? values[l] : l + ' ' + values[l]))
    .filter(Boolean)
    .join(' · ')
export function parseLocation(address, facts = {}, order = levels) {
  const values = {}
  for (const l of order) if (l !== 'Property' && facts[l.toLowerCase()]) values[l] = facts[l.toLowerCase()]
  const pieces = address.split(/\s*·\s*/)
  const rest = []
  for (const piece of pieces) {
    const field = order.find(
      (l) => l !== 'Property' && piece.toLowerCase().startsWith(l.toLowerCase() + ' '),
    )
    if (field) values[field] = piece.slice(field.length + 1)
    else rest.push(piece)
  }
  values.Property = rest.join(' · ') || pieces.at(-1)
  return values
}
export function locationValues(order, input, previous = {}) {
  check(
    input &&
      typeof input === 'object' &&
      !Array.isArray(input) &&
      Object.keys(input).every((k) => order.includes(k)),
    'Only enter levels configured for this society.',
  )
  const next = { ...previous }
  for (const [k, v] of Object.entries(input)) next[k] = v ? line(v, k, 100) : ''
  check(next.Property, 'Enter the property number or name.')
  line(addressOf(next, order), 'Address', 150)
  return next
}
export function shownLocation(order, values) {
  return Object.fromEntries(order.map((k) => [k, values[k] || '']))
}
export function withLevels(facts, location, order) {
  const next = { ...facts }
  for (const l of ['Phase', 'Sector', 'Block', 'Street']) {
    if (order.includes(l)) next[l.toLowerCase()] = location[l] || ''
    else delete next[l.toLowerCase()]
  }
  return next
}
export async function writeLocation(db, slug, p, location, order) {
  const address = line(addressOf(location, order), 'Address', 150)
  await db.query(
    'UPDATE access_properties SET location=$3,address=$4,facts=$5 WHERE society=$1 AND id=$2',
    [slug, p.id, location, address, withLevels(p.facts, location, order)],
  )
}
export async function readdress(db, slug, order, rename) {
  hierarchy(order)
  const props = await rows(
    db,
    'SELECT id,address,location,facts FROM access_properties WHERE society=$1 AND retired_at IS NULL ORDER BY address',
    slug,
  )
  let n = 0
  for (const p of props) {
    const data = p.location.Property ? p.location : parseLocation(p.address, p.facts, order)
    if (rename) {
      if (
        data[rename.level] !== rename.old ||
        Object.entries(rename.parent || {}).some(([k, v]) => (data[k] || '') !== v)
      )
        continue
      data[rename.level] = rename.name
    }
    if (rename || !p.location.Property || addressOf(data, order) !== p.address) {
      await writeLocation(db, slug, p, data, order)
      n++
    }
  }
  if (rename) {
    for (const b of await rows(db, 'SELECT id,location FROM registry_buildings WHERE society=$1', slug)) {
      if (
        b.location[rename.level] !== rename.old ||
        Object.entries(rename.parent || {}).some(([k, v]) => (b.location[k] || '') !== v)
      )
        continue
      b.location[rename.level] = rename.name
      await db.query('UPDATE registry_buildings SET location=$3 WHERE society=$1 AND id=$2', [
        slug,
        b.id,
        b.location,
      ])
    }
  }
  return n
}

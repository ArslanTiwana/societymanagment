/** Match property against rate criteria (D263, D255, D232). */
export function matchesCriteria(property, rules, rate, asOf) {
  if (rate.archived_at) return false
  if (rate.effective_from > asOf) return false
  if (rate.effective_to && rate.effective_to < asOf) return false
  const c = rate.criteria || {}
  const facts = property.facts || {}
  const cls = property.registry_class
  if (c.classes?.length && !c.classes.includes(cls)) return false
  const cat = facts.category || property.category
  if (c.categories?.length && cat && !c.categories.includes(cat)) return false
  if (c.sizes?.length) {
    const size = facts.size || ''
    if (!c.sizes.includes(size)) return false
  }
  if (c.occupancy === 'occupied') {
    const occ = facts.occupied
    if (!occ || occ < 1) return false
  } else if (c.occupancy === 'vacant') {
    const occ = facts.occupied
    if (occ && occ > 0) return false
  }
  const levels = rules?.properties?.levels || []
  const loc = { ...property.location, ...facts }
  for (const [key, value] of Object.entries(c.location || {})) {
    if (value == null || value === '') continue
    if (!levels.includes(key)) continue
    const actual = loc[key.toLowerCase()] ?? loc[key]
    if (String(actual || '').toLowerCase() !== String(value).toLowerCase()) return false
  }
  return true
}

export function periodKey(rate, periodMonth, propertyId) {
  if (rate.schedule === 'Monthly') return periodMonth.slice(0, 7)
  return 'once:' + rate.id + ':' + propertyId
}

export function resolveException(exceptions, propertyId, rateId, asOf) {
  const active = exceptions.filter(
    (e) =>
      e.property === propertyId &&
      (!e.rate || e.rate === rateId) &&
      e.effective_from <= asOf &&
      (!e.effective_to || e.effective_to >= asOf),
  )
  return active[0] || null
}

export function resolvePayer(property, holder, links, criteria, portion) {
  if (criteria?.payer === 'renter' && portion) {
    const link = links.find((l) => l.state === 'active' && l.portion === portion)
    if (link) return { payer: link.person, portion }
  }
  return { payer: holder, portion: portion || null }
}
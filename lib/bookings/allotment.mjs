import { randomUUID } from 'node:crypto'
import { key, dateOnly } from '../access/core.mjs'
import { check, line, Invalid } from '../validation.mjs'
import { make, indexes, validateDistinct, insert, record, reference } from '../registry/model.mjs'
import { normalize, recordClass } from '../registry/options.mjs'
import { ballotColumns } from './terms.mjs'

async function records(ctx) {
  return ctx.model.access_properties.findMany({
    where: { society: ctx.slug },
    include: { booking_allotments: { select: { id: true } } },
    orderBy: { address: 'asc' },
  })
}
function available(p) {
  return (
    !!p &&
    recordClass(p).toLowerCase() === 'plot' &&
    !p.retired_at &&
    !p.inheritance &&
    !p.building_id &&
    !p.booking_allotments &&
    !p.facts.occupied &&
    !p.facts.building &&
    !p.facts.confirmed &&
    !p.facts.certificate
  )
}
export async function plots(ctx) {
  return (await records(ctx))
    .filter((p) => !p.retired_at && recordClass(p).toLowerCase() === 'plot')
    .map((p) => ({
      id: p.id,
      reference: p.registry_ref,
      address: p.address,
      holder: p.holder,
      category: p.facts.type,
      size: p.facts.size,
      eligible: available(p),
    }))
}
function prepare(ctx, file, property, ref, location, allotted) {
  check(file, 'Unknown file reference.', 404)
  check(file.status === 'Booked', 'Use an approved file without an allotment.', 409)
  const holder = ctx.owners.get(file.holder)
  check(holder && holder.status !== 'deceased', 'Review the holder before allotment.')
  const latest = file.booking_holders[0]?.since || file.booked
  check(allotted >= latest.toISOString().slice(0, 10), 'The decision predates the current holder.')
  let plot = property
  if (plot) {
    check(available(plot), 'Choose a vacant plot without an existing allotment.', 409)
    check(plot.holder === file.holder, 'This plot belongs to a different member.')
    check(
      plot.facts.type === file.category && normalize(plot.facts.size) === normalize(file.size),
      'The plot category or size does not match this file.',
    )
  } else {
    plot = make(ctx, {
      kind: 'Plot',
      reference: ref,
      location,
      type: file.category,
      size: file.size,
      holder: file.holder,
    })
    plot.facts.awaiting = true
    const conflict = ctx.index.match(plot)
    check(!conflict, 'Check the reference or address against ' + conflict + '.', 409)
  }
  return {
    file,
    plot,
    existing: !!property,
    snapshot: {
      address: plot.address,
      plotReference: plot.registry_ref,
      name: holder.name,
      login: holder.login,
    },
  }
}
function review(ctx, files, rows, allotted) {
  const levels = ctx.rules.levels,
    header = ballotColumns(levels)
  check(Array.isArray(rows) && rows.length > 1 && rows.length <= 501, 'Use a ballot sheet with 1–500 rows.')
  check(
    Array.isArray(rows[0]) &&
      rows[0].length === header.length &&
      header.every((h, i) => h === String(rows[0][i]).trim()),
    'Use the headings in the current society template.',
  )
  const byRef = new Map(ctx.props.map((p) => [normalize(p.registry_ref), p]))
  const byFile = new Map(files.map((f) => [f.ref_key, f]))
  const entries = [],
    seen = new Map()
  function note(k, item) {
    const previous = seen.get(k)
    if (previous) {
      for (const [one, other] of [
        [previous, item],
        [item, previous],
      ]) {
        if (one.status === 'Error') continue
        one.status = 'Duplicate'
        one.message = 'Conflicts with row ' + other.row + '.'
      }
    } else seen.set(k, item)
  }
  for (const [i, row] of rows.slice(1).entries()) {
    check(Array.isArray(row), 'Each result must be a row.')
    if (!row.some((v) => String(v ?? '').trim())) continue
    const entry = { row: i + 2, status: 'Ready', message: 'Ready for allotment' }
    entries.push(entry)
    try {
      check(
        row.length <= header.length &&
          row.every((v) => v == null || typeof v === 'string' || Number.isFinite(v)),
        'Check the values and column count.',
      )
      const [ref, plotRef, ...address] = header.map((_, j) => String(row[j] ?? '').trim())
      entry.reference = ref.slice(0, 48)
      entry.plotReference = plotRef.slice(0, 48)
      if (ref) note('file:' + ref.toLowerCase(), entry)
      if (plotRef) note('plot:' + normalize(plotRef), entry)
      const file = byFile.get(reference(ref).toLowerCase())
      const plot = byRef.get(normalize(reference(plotRef)))
      check(
        !plot || plot.registry_ref.toLowerCase() === plotRef.toLowerCase(),
        'Enter the exact registered plot reference.',
      )
      check(!plot || address.every((v) => !v), 'Leave address fields empty for existing plots.')
      const location = Object.fromEntries(levels.map((l, i) => [l, address[i]]))
      const result = prepare(ctx, file, plot, plotRef, location, allotted)
      entry.address = result.plot.address
      entry.result = result
      if (!plot) note('address:' + normalize(entry.address), entry)
    } catch (error) {
      if (!(error instanceof Invalid)) throw error
      entry.status = 'Error'
      entry.message = error.message
    }
  }
  check(entries.length, 'The ballot sheet contains no results.')
  // Treat omitted street numbers the same as a registry import.
  if (levels.includes('Street')) {
    const groups = new Map()
    for (const item of entries) {
      if (!item.result || item.result.existing) continue
      const loc = item.result.plot.location
      const area = levels
        .filter((l) => l !== 'Street')
        .map((l) => normalize(loc[l]))
        .join('|')
      if (!groups.has(area)) groups.set(area, [])
      groups.get(area).push(item)
    }
    for (const group of groups.values()) {
      if (group.length > 1 && group.some((i) => !i.result.plot.location.Street))
        for (const item of group) note('area:' + group[0].row, item)
    }
  }
  return entries
}
async function issue(ctx, items, method, decision, allotted) {
  const { slug: society, model } = ctx
  check(
    !(await model.service_cases.findFirst({
      where: { society, module: '10', file_id: { in: items.map((r) => r.file.id) }, closed_at: null },
    })),
    'Resolve the pending transfer first.',
    409,
  )
  const fresh = items.filter((r) => !r.existing).map((r) => r.plot)
  if (fresh.length) {
    validateDistinct(ctx, fresh)
    await insert(ctx, fresh)
  }
  const existing = items.filter((r) => r.existing).map((r) => r.plot.id)
  if (existing.length)
    await ctx.db.query(
      "UPDATE access_properties SET facts=jsonb_set(facts,'{awaiting}','true') WHERE society=$1 AND id=ANY($2::uuid[])",
      [society, existing],
    )
  const allocations = items.map(({ file, plot, snapshot }) => ({
    society,
    file_id: file.id,
    property: plot.id,
    method,
    decision,
    allotted: new Date(allotted),
    letter: 'AL-' + randomUUID().slice(0, 13).toUpperCase(),
    snapshot,
  }))
  await model.booking_allotments.createMany({ data: allocations })
  const { count } = await model.booking_files.updateMany({
    where: { society, id: { in: allocations.map((a) => a.file_id) }, status: 'Booked' },
    data: { status: 'Allotted' },
  })
  check(count === items.length, 'Review changed allotments and try again.', 409)
  await model.booking_events.createMany({
    data: allocations.map((a) => ({
      society,
      file_id: a.file_id,
      event: 'Plot allotted',
      snapshot: {
        actor: ctx.actor.login,
        method,
        decision,
        allotted,
        letter: a.letter,
        property: a.property,
      },
    })),
  })
  await record(
    ctx,
    'Plot allotment',
    [],
    allocations.map((a) => a.property),
    decision,
    { method, allotted, files: items.map((r) => r.file.reference) },
  )
  await model.land_settings.updateMany({ where: { society }, data: { version: { increment: 1 } } })
  return { count }
}
export async function allot(ctx, b) {
  const decision = line(b.decision, 'Decision reference', 100)
  const allotted = dateOnly(b.allotted)
  check(allotted <= ctx.day, 'Use a decision dated today or earlier.')
  const single = b.op === 'allot'
  const files = await ctx.model.booking_files.findMany({
    where: { society: ctx.slug, ...(single ? { id: key(b.id) } : {}) },
    select: {
      id: true,
      reference: true,
      ref_key: true,
      holder: true,
      booked: true,
      category: true,
      size: true,
      status: true,
      booking_holders: { orderBy: { id: 'desc' }, take: 1, select: { since: true } },
    },
  })
  ctx.props = await records(ctx)
  ctx.index = indexes(ctx.props, ctx.rules.levels)
  if (single) {
    check(['Manual', 'External ballot'].includes(b.method), 'Choose manual allotment or external ballot.')
    const plot = b.property ? ctx.props.find((p) => p.id === key(b.property)) : null
    check(!b.property || plot, 'Plot not found.', 404)
    const item = prepare(ctx, files[0], plot, b.plotReference, b.location, allotted)
    await issue(ctx, [item], b.method, decision, allotted)
    return { id: b.id }
  }
  const entries = review(ctx, files, b.rows, allotted)
  if (b.op === 'preview') return { rows: entries.map(({ result, ...row }) => row) }
  check(
    Array.isArray(b.confirmed) && b.confirmed.length && b.confirmed.length <= 500,
    'Confirm at least one result.',
  )
  const chosen = new Set(b.confirmed)
  const items = entries.filter((r) => chosen.has(r.row) && r.status === 'Ready').map((r) => r.result)
  check(
    items.length === b.confirmed.length,
    'Some selected rows are invalid. Review the results again.',
    409,
  )
  return issue(ctx, items, 'External ballot', decision, allotted)
}

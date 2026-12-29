import { check, line } from '../validation.mjs'
import { deny, key, dateOnly } from '../access/core.mjs'
const date = (d) => d?.toISOString().slice(0, 10)
export async function directory(ctx) {
  const { model, slug: society, properties, actor, resident, code, config } = ctx
  const byId = new Map(properties.map((p) => [p.id, p]))
  const links = await model.access_links.findMany({
    where: {
      society,
      property: { in: [...byId.keys()] },
      access_people: { kind: code === '13' ? 'family' : 'renter' },
    },
    select: { id: true, person: true, property: true, state: true, portion: true, starts: true, ends: true },
    orderBy: { id: 'asc' },
  })
  const rows = []
  function add(id, property, person, state, link) {
    const p = byId.get(property)
    if (resident && actor.id !== p.holder && actor.id !== person) return
    const user = ctx.find(person)
    const verified = code === '13' && config[id]?.person === person ? config[id].date : null
    rows.push({
      id,
      property,
      person,
      address: p.address,
      name: user.name,
      role: user.kind,
      state,
      verified,
      portion: link?.portion,
      starts: date(link?.starts),
      ends: date(link?.ends),
    })
  }
  if (code === '13') for (const p of properties) add(p.id, p.id, p.holder, ctx.find(p.holder).status)
  for (const l of links) if (!resident || l.state !== 'ended') add(l.id, l.property, l.person, l.state, l)
  return rows
}
export async function change(ctx, b) {
  deny(ctx.rights.edit && !ctx.resident)
  const row = (await directory(ctx)).find((r) => r.id === key(b.id))
  check(row?.state === 'active', 'Choose a current record.', 409)
  if (ctx.code === '13') {
    check(b.op === 'verify' && row.person === b.person, 'Confirm the current resident.')
  } else {
    check(b.op === 'renew', 'Choose a lease renewal.')
    const ends = dateOnly(b.ends)
    check(ends > ctx.day && ends > (row.ends || row.starts || ctx.day), 'Choose a later lease end date.')
    await ctx.model.access_links.update({
      where: { id: row.id, society: ctx.slug },
      data: { ends: new Date(ends) },
    })
  }
  const scope = { society: ctx.slug, module: ctx.code }
  const event = {
    person: row.person,
    date: ctx.day,
    by: ctx.actor.login,
    id: row.id,
    op: b.op,
    previous: row.ends || null,
    ends: b.op === 'renew' ? b.ends : null,
  }
  const config = { ...ctx.config, [row.id]: event, history: [...(ctx.config.history || []), event] }
  await ctx.model.service_settings.upsert({
    where: { society_module: scope },
    create: { ...scope, config },
    update: { config },
  })
  return { ok: true }
}

export async function contact(ctx, b) {
  const entries = ctx.config.entries || []
  const old = entries.find((e) => e.id === b.id)
  if (b.id) check(old, 'Contact unavailable.', 404)
  let entry
  if (b.op === 'save') {
    deny(old ? ctx.rights.edit : ctx.rights.create)
    const phone = line(b.phone, 'Telephone', 25).replace(/[ ()-]/g, '')
    check(/^\+?[0-9]{2,15}$/.test(phone), 'Enter a valid telephone number.')
    const name = line(b.name, 'Service', 70)
    check(
      !entries.some((e) => e.id !== b.id && e.phone === phone && e.name.toLowerCase() === name.toLowerCase()),
      'Contact already listed.',
      409,
    )
    entry = {
      id: old?.id || crypto.randomUUID(),
      name,
      phone,
      category: line(b.category, 'Category', 50),
      hours: line(b.hours, 'Availability', 60),
      published: false,
    }
  } else {
    check(old && ['publish', 'unpublish', 'remove'].includes(b.op))
    if (b.op === 'remove') deny(!old.published && ctx.allowed('19', 'Delete'))
    else {
      deny(ctx.rights.approve)
      if (b.op === 'publish') check(b.confirmed === true, 'Confirm the number with the provider first.')
      entry = { ...old, published: b.op === 'publish', verified: ctx.day }
    }
  }
  const next = entries.filter((e) => e.id !== b.id)
  if (entry) next.push(entry)
  const history = [
    ...(ctx.config.history || []),
    { actor: ctx.actor.login, op: b.op, at: new Date().toISOString(), contact: entry || old },
  ]
  const scope = { society: ctx.slug, module: '19' },
    config = { entries: next, history }
  await ctx.model.service_settings.upsert({
    where: { society_module: scope },
    create: { ...scope, config },
    update: { config },
  })
  return { ok: true }
}

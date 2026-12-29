import { transaction } from '../data.mjs'
import { context, finishDepartures, deny, key } from '../access/core.mjs'
import { check } from '../validation.mjs'
import { today } from '../org/model.mjs'
import { can } from '../access/policy.mjs'
import { currentReview, attach } from './core.mjs'
import * as possession from '../possession/service.mjs'
import * as transfers from '../transfers/service.mjs'
import * as certificates from '../certificates/service.mjs'

import * as community from '../community/service.mjs'
import { communityPaths } from '../catalog.mjs'
const services = {
  ...Object.fromEntries(Object.keys(communityPaths).map((k) => [k, community])),
  '09': possession,
  10: transfers,
  11: certificates,
}
const iso = (d) => d?.toISOString().slice(0, 10) || null
async function load(ctx, code) {
  const { db, slug: society, actor, surface } = ctx
  const model = db.prisma,
    resident = surface === 'resident',
    owner = actor.kind === 'owner'
  const enabled = (k) => ctx.society.modules[k] === 'Enabled'
  const allowed = (k, act = 'View') =>
    !resident && enabled(k) && can(actor, k + ':View') && can(actor, k + ':' + act)
  deny(resident ? enabled(code) && (owner || code === '11' || code >= '13') : allowed(code))
  const rights = {
    create: resident || allowed(code, 'Create'),
    edit: allowed(code, 'Edit'),
    approve: allowed(code, 'Approve'),
    reject: allowed(code, 'Reject'),
    export: allowed(code, 'Export'),
    configure: !!actor.super,
  }
  const scope = { society, module: code }
  const who = owner ? { holder: actor.id } : { access_links: { some: { person: actor.id, state: 'active' } } }
  if (code === '19') {
    const config =
      (await model.service_settings.findUnique({ where: { society_module: scope } }))?.config || {}
    Object.assign(ctx, {
      resident,
      model,
      code,
      rights,
      allowed,
      config,
      day: today(),
      properties: [],
      files: [],
      items: [],
    })
    return
  }
  const properties = await model.access_properties.findMany({
    where: { society, retired_at: null, ...(resident ? who : {}) },
    orderBy: { address: 'asc' },
  })
  const files =
    code >= '12' || code === '09' || !enabled('08') || (!owner && resident)
      ? []
      : await model.booking_files.findMany({
          where: { society, status: 'Booked', ...(resident ? { holder: actor.id } : {}) },
          select: { id: true, reference: true, holder: true, category: true, size: true, booked: true },
          orderBy: { reference: 'asc' },
        })
  const settings = await model.service_settings.findUnique({ where: { society_module: scope } })
  Object.assign(ctx, {
    resident,
    model,
    code,
    day: today(),
    properties,
    files,
    rights,
    allowed,
    config: settings?.config || {},
  })
  const where = { ...scope, ...(resident ? { applicant: actor.id } : {}) }
  if (resident && code === '18') where.data = { path: ['internal'], equals: false }
  const items = await model.service_cases.findMany({ where, orderBy: { created_at: 'desc' } })
  const docs = items.length
    ? await model.case_documents.findMany({
        where: { society, case_id: { in: items.map((i) => i.id) } },
        select: { case_id: true, id: true, name: true, label: true, at: true },
        orderBy: { at: 'asc' },
      })
    : []
  const reviews = new Map()
  if (!resident && ctx.org)
    for (const w of await model.work_items.findMany({
      where: { ...scope, case_id: { not: null }, resolved_at: null },
    }))
      reviews.set(w.case_id, currentReview(ctx, w))
  const people = new Map(ctx.people.map((p) => [p.id, p.name]))
  const byCase = Map.groupBy(docs, (d) => d.case_id)
  ctx.items = items.map(({ token, ...c }) => ({
    ...c,
    issued: iso(c.issued),
    expires: iso(c.expires),
    applicantName: people.get(c.applicant),
    verification: token && code === '11' ? '/' + society + '/certificates/' + token : null,
    documents: byCase.get(c.id) || [],
    review: reviews.get(c.id) || null,
  }))
  const lookup = new Map(ctx.items.map((c) => [c.id, c]))
  ctx.get = (id) => {
    const item = lookup.get(key(id))
    check(item, 'Application not found.', 404)
    return item
  }
}
async function listing(ctx) {
  const { properties, files, code, config, settings, rights, items, actor, resident, day, society, slug } =
    ctx
  const owners =
    code >= '12'
      ? []
      : ctx.people
          .filter((p) => p.kind === 'owner' && (!resident || p.id === actor.id))
          .map(({ id, name, status, login }) => ({ id, name, status, login }))
  const output = await services[code].listing(ctx)
  if (output.rows)
    return { version: settings.version, rights, slug, day, resident, actor: { kind: actor.kind }, ...output }
  return {
    version: settings.version,
    rights,
    day,
    config: resident || code >= '12' ? {} : config,
    slug,
    resident,
    profile: society.profile,
    items: resident
      ? items.map((i) => ({ ...i, history: i.history.map(({ event, at }) => ({ event, at })) }))
      : items,
    files,
    owners,
    properties:
      code >= '12'
        ? properties.map(({ id, address }) => ({ id, address }))
        : properties.map(({ id, registry_ref, address, holder, shares, facts, inheritance }) => ({
            id,
            reference: registry_ref,
            address,
            holder: resident && actor.id !== holder ? null : holder,
            shares: resident ? undefined : shares,
            facts,
            inheritance,
          })),
    actor: { id: actor.id, name: actor.name, kind: actor.kind },
    ...output,
  }
}
export async function cases(pool, slug, surface, token, code, q = {}, b = null) {
  deny(['office', 'staff', 'resident'].includes(surface) && token && Object.hasOwn(services, code))
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    if (!b) await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
    const ctx = await context(db, slug, surface, token, !!b)
    await load(ctx, code)
    if (!b) {
      if (q.document) {
        check(ctx.get, 'No documents available.', 404)
        const doc = await ctx.model.case_documents.findFirst({
          where: { society: slug, id: key(q.document), case_id: ctx.get(q.item).id },
        })
        check(doc, 'Document not found.', 404)
        return doc
      }
      if (q.pdf) {
        check(ctx.get, 'No letter available.', 404)
        const item = ctx.get(q.pdf)
        check(item.letter && item.issued, 'No letter has been issued.', 404)
        return { item, profile: ctx.society.profile, day: ctx.day }
      }
      return listing(ctx)
    }
    if (ctx.resident) deny(['apply', 'attach'].includes(b.op) && !['13', '14', '19'].includes(code))
    if (b.op === 'attach') deny(!!ctx.get)
    check(b.version === ctx.settings.version, 'Records changed. Refresh to see the latest application.', 409)
    const result =
      b.op === 'attach' ? await attach(ctx, ctx.get(b.id), b) : await services[code].command(ctx, b)
    await ctx.model.access_settings.update({
      where: { society: slug },
      data: { version: { increment: 1 } },
    })
    return result || { ok: true }
  })
}
export async function verifyCertificate(pool, slug, token, day = today()) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null
  const c = await pool.prisma.service_cases.findFirst({
    where: { society: slug, module: '11', token, issued: { not: null } },
    select: {
      title: true,
      reference: true,
      status: true,
      issued: true,
      expires: true,
      revoked_at: true,
      societies: { select: { profile: true } },
    },
  })
  if (!c) return null
  const issued = iso(c.issued),
    expires = iso(c.expires)
  const status =
    c.revoked_at || c.status === 'Revoked'
      ? 'Revoked'
      : expires && expires < day
        ? 'Expired'
        : issued > day || c.status !== 'Issued'
          ? 'Invalid'
          : 'Valid'
  return {
    society: c.societies.profile.name,
    title: c.title,
    reference: c.reference,
    status,
    issued,
    expires,
  }
}

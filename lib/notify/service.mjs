import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { check, line } from '../validation.mjs'
import { deliver } from './deliver.mjs'

const CODE = '38'

function allowedHref(ctx, href) {
  if (!href || href[0] !== '#') return ''
  const tab = href.slice(1).split('/')[0]
  const map = {
    legal: '37',
    inbox: '38',
    community: '39',
    water: '30',
    dashboard: '04',
    billing: '20',
    departments: '03',
    activity: '39',
  }
  const code = map[tab]
  if (!code) return href
  if (ctx.society.modules[code] !== 'Enabled') return ''
  if (ctx.surface === 'resident') {
    if (['legal', 'dashboard', 'departments'].includes(tab)) return ''
    return href
  }
  if (ctx.surface === 'staff' && !can(ctx.actor, code + ':View') && tab !== 'inbox' && tab !== 'activity')
    return ''
  return href
}

async function workspace(ctx) {
  const { db, slug, actor, surface } = ctx
  const office = surface === 'office' || actor.super
  const items = office
    ? await rows(
        db,
        `SELECT id,title,body,href,source,unread,created_at,audience
         FROM inbox_notifications
         WHERE society=$1 AND audience='office'
         ORDER BY created_at DESC LIMIT 80`,
        slug,
      )
    : await rows(
        db,
        `SELECT id,title,body,href,source,unread,created_at,audience
         FROM inbox_notifications
         WHERE society=$1 AND audience='person' AND person=$2
         ORDER BY created_at DESC LIMIT 80`,
        slug,
        actor.id,
      )
  return {
    version: ctx.settings.version,
    unread: items.filter((n) => n.unread).length,
    items: items.map((n) => ({ ...n, href: allowedHref(ctx, n.href) })),
    rights: {
      view: true,
      create: can(actor, '38:Create'),
    },
  }
}

async function mutate(ctx, b) {
  const { db, slug, actor, surface } = ctx
  if (b.op === 'read') {
    const office = surface === 'office' || actor.super
    const row = office
      ? await one(
          db,
          `UPDATE inbox_notifications SET unread=false
           WHERE society=$1 AND id=$2 AND audience='office' RETURNING href`,
          [slug, key(b.id)],
        )
      : await one(
          db,
          `UPDATE inbox_notifications SET unread=false
           WHERE society=$1 AND id=$2 AND audience='person' AND person=$3 RETURNING href`,
          [slug, key(b.id), actor.id],
        )
    check(row, 'Notice not found.', 404)
    const href = allowedHref(ctx, row.href)
    check(href || row.href === '' || !row.href, 'This item is no longer available.', 403)
    return { href }
  }
  if (b.op === 'readAll') {
    const office = surface === 'office' || actor.super
    if (office)
      await db.query(
        `UPDATE inbox_notifications SET unread=false WHERE society=$1 AND audience='office' AND unread`,
        [slug],
      )
    else
      await db.query(
        `UPDATE inbox_notifications SET unread=false
         WHERE society=$1 AND audience='person' AND person=$2 AND unread`,
        [slug, actor.id],
      )
    return
  }
  if (b.op === 'send') {
    deny(can(ctx.actor, '38:Create'))
    const title = line(b.title, 'Title', 80)
    const body = line(b.body, 'Message', 240)
    const audience = b.audience
    check(['office', 'residents', 'staff'].includes(audience), 'Choose who should receive this notice.')
    await deliver(db, slug, {
      office: audience === 'office',
      residents: audience === 'residents',
      staff: audience === 'staff',
      title,
      body,
      href: audience === 'residents' ? '#community' : '#inbox',
      source: CODE,
    })
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function inbox(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff', 'resident'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const ctx = await context(db, slug, surface, token, !!b)
    deny(ctx.society.modules[CODE] === 'Enabled')
    if (!b) return workspace(ctx)
    check(ctx.settings.version === b.version, 'Records changed. Refresh and try again.', 409)
    const extra = await mutate(ctx, b)
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return { ...(await workspace(ctx)), ...extra }
  })
}

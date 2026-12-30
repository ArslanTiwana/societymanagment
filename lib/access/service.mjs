import { readOrg, enabledOrg } from '../org/model.mjs'
import { ticketRef, attachLine } from '../operations/shared.mjs'
import { organizationView, orgCommand, refreshOrg } from '../org/service.mjs'
import { review, requestQueue } from './requests.mjs'
import { one, transaction } from '../data.mjs'
import { line, check, Invalid } from '../validation.mjs'
import { personnel, can, effective, serviceModules, visibleRecord, canPay, entryKinds } from './policy.mjs'
import { context, deny, rows, finishDepartures, key } from './core.mjs'
import { register, household, transfer, preview } from './housing.mjs'
import { staff, task, credential } from './staff.mjs'
import { requestEmail, mailReady } from './recovery.mjs'

async function residentView(ctx) {
  const { db, slug, actor, society } = ctx
  const owner = actor.kind === 'owner'
  const all = owner
    ? await rows(
        db,
        `SELECT id,address,holder,inheritance FROM access_properties
   WHERE society=$1 AND holder=$2 AND retired_at IS NULL ORDER BY address`,
        slug,
        actor.id,
      )
    : await rows(
        db,
        `SELECT p.id,p.address,p.inheritance FROM access_properties p JOIN access_links l ON l.property=p.id
    WHERE p.society=$1 AND p.retired_at IS NULL AND l.person=$2 AND l.state IN ('active','vacated') ORDER BY p.address`,
        slug,
        actor.id,
      )
  const ids = all.map((p) => p.id)
  const links = await rows(
    db,
    `SELECT l.id,l.property,l.person,l.state,l.portion,l.starts::text,l.ends::text,
   l.agreement IS NOT NULL AS attached,p.kind,p.full_name AS name,p.login,p.status
   FROM access_links l JOIN access_people p ON l.person=p.id WHERE l.society=$1 AND
   l.property=ANY($2) AND ($3::boolean OR l.person=$4) ORDER BY p.full_name`,
    slug,
    ids,
    owner,
    actor.id,
  )
  const recs = await rows(
    db,
    `SELECT r.*,p.full_name AS creator FROM resident_records r
  JOIN access_people p ON p.id=r.person WHERE r.society=$1 AND r.property=ANY($2) ORDER BY title`,
    slug,
    ids,
  )
  const records = recs
    .filter(
      (r) =>
        society.modules[serviceModules[r.kind]] === 'Enabled' &&
        visibleRecord(
          actor,
          links.find((l) => l.property === r.property && l.state !== 'ended'),
          r,
        ),
    )
    .map((r) => {
      const pay = society.modules['21'] === 'Enabled' && canPay(actor, r)
      const edit = r.person === actor.id && r.kind !== 'Bill' && r.status === 'Open' && !r.retained
      const { payer, ...safe } = r
      return { ...safe, pay, edit }
    })
  const payments =
    society.modules['21'] === 'Enabled'
      ? await rows(
          db,
          `SELECT id,bill,amount,reference,status,submitted_at FROM access_payments WHERE society=$1 AND bill=ANY($2) AND ($3::boolean OR person=$4) ORDER BY submitted_at DESC`,
          slug,
          records.filter((r) => r.kind === 'Bill').map((r) => r.id),
          actor.kind !== 'renter',
          actor.id,
        )
      : []
  const categories = enabledOrg(society)
    ? (await readOrg(db, slug)).routes
        .filter(
          (r) => !r.disabled && ['26', '39'].includes(r.module) && society.modules[r.module] === 'Enabled',
        )
        .map(({ id, module, name }) => ({ id, module, name }))
    : []
  return { properties: all, links, records, payments, categories }
}
import { shownLocation } from '../land/location.mjs'
async function officeView(ctx) {
  const { db, actor, people, slug, settings, roles, society, manage, residents, admin, enabled } = ctx
  const result = {
    manage,
    residents,
    roles: actor.super && enabled ? roles : [],
    employees: [],
    members: [],
    levels: society.rules.properties.levels,
    properties: [],
    links: [],
    work: [],
    log: [],
    transfers: [],
  }
  if (residents && enabled) {
    result.members = people.filter((p) => !personnel.includes(p.kind))
    const entities = new Set(
      (
        await rows(
          db,
          "SELECT owner_id FROM memberships WHERE society=$1 AND type<>'Individual' AND owner_id IS NOT NULL",
          slug,
        )
      ).map((x) => x.owner_id),
    )
    result.members = result.members.map((p) => (entities.has(p.id) ? { ...p, entity: true } : p))
    result.settings = { ...settings, suggested: preview(ctx) }
    result.properties = await rows(
      db,
      'SELECT * FROM access_properties WHERE society=$1 AND retired_at IS NULL ORDER BY address',
      slug,
    )
    for (const p of result.properties) p.location = shownLocation(result.levels, p.location)
    result.links = await rows(
      db,
      `SELECT id,property,person,state,portion,starts::text,ends::text,closed_at,agreement IS NOT NULL AS attached
     FROM access_links WHERE society=$1 ORDER BY closed_at NULLS FIRST`,
      slug,
    )
    result.transfers = await rows(
      db,
      'SELECT * FROM access_transfers WHERE society=$1 ORDER BY at DESC',
      slug,
    )
  }
  result.review = enabled && admin && can(actor, 'Review account log')
  result.assign = enabled && admin && can(actor, 'Reassign work')
  if (manage || result.assign) {
    result.employees = people
      .filter((p) => personnel.includes(p.kind))
      .map((p) => {
        if (actor.super) return { ...p, permissions: effective(p, roles) }
        const { id, name, job, issued, status, login, kind, end_date } = p
        return { id, name, job, issued, status, login, kind, end_date }
      })
  }
  if (!enabled) return { ...result, payments: [], requests: [], ...(await organizationView(ctx)) }
  if (result.review)
    result.log = await rows(
      db,
      `SELECT a.event,a.actor,a.at,p.login FROM access_audit a
   JOIN access_people p ON a.affected=p.id WHERE a.society=$1 ORDER BY a.id DESC`,
      slug,
    )
  if (!ctx.org)
    result.work = (
      await rows(
        db,
        `SELECT w.id,w.membership_id,w.booking_id,w.case_id,w.module,w.title,w.department,w.assigned_to,w.approval,w.escalated,p.full_name AS assignee
   FROM work_items w LEFT JOIN access_people p ON p.id=w.assigned_to
   WHERE w.society=$1 AND w.resolved_at IS NULL ORDER BY w.id DESC`,
        slug,
      )
    ).filter((w) => society.modules[w.module] === 'Enabled' && can(actor, w.module + ':View'))
  return { ...result, ...(await requestQueue(ctx)), ...(await organizationView(ctx)) }
}
export async function inspect(pool, slug, surface, token, agreement) {
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
    const ctx = await context(db, slug, surface, token, false)
    const { actor, settings, society } = ctx
    if (agreement) {
      const file = await one(
        db,
        `SELECT l.agreement FROM access_links l JOIN access_properties p ON p.id=l.property
      WHERE l.society=$1 AND l.id=$2 AND (l.person=$3 OR p.holder=$3 OR $4::boolean)`,
        [slug, key(agreement), actor.id, ctx.residents],
      )
      deny(file?.agreement)
      return file.agreement
    }
    const view = surface === 'resident' ? await residentView(ctx) : await officeView(ctx)
    const { rules, ...publicSociety } = society
    return { actor, society: publicSociety, version: settings.version, email: mailReady(), ...view }
  })
}
async function serviceEntry(ctx, b) {
  const { actor, db, slug, society } = ctx
  deny(ctx.surface === 'resident')
  const prop = await ctx.property(b.property)
  const link = await one(
    db,
    "SELECT * FROM access_links WHERE person=$1 AND property=$2 AND state IN ('active','vacated')",
    [actor.id, prop.id],
  )
  deny(link || prop.holder === actor.id)
  if (b.op === 'withdraw') {
    const r = await one(
      db,
      "SELECT * FROM resident_records WHERE property=$1 AND id=$2 AND person=$3 AND status='Open'",
      [prop.id, key(b.id), actor.id],
    )
    deny(r && !r.retained && r.kind !== 'Bill' && society.modules[serviceModules[r.kind]] === 'Enabled')
    await db.query(
      `UPDATE resident_records SET status='Cancelled',refund_due=CASE WHEN kind='Booking' AND paid>0
    THEN round(paid*refund_percent::numeric/100) ELSE NULL END WHERE id=$1`,
      [r.id],
    )
    return
  }
  deny(
    Object.hasOwn(serviceModules, b.kind) &&
      !entryKinds.includes(b.kind) &&
      b.kind !== 'Bill' &&
      society.modules[serviceModules[b.kind]] === 'Enabled',
  )
  deny(!(link?.state === 'vacated' && entryKinds.includes(b.kind)))
  const future = ['Booking', 'Home visit'].includes(b.kind)
  if (future) check(typeof b.date === 'string' && Date.parse(b.date) > Date.now(), 'Choose a future time.')
  if (b.kind === 'Booking') deny(society.features['39'].reservations)
  if (b.category) {
    deny(enabledOrg(society) && ['26', '39'].includes(serviceModules[b.kind]))
    const o = await readOrg(db, slug)
    check(
      o.routes.some((r) => !r.disabled && r.id === b.category && r.module === serviceModules[b.kind]),
      'Choose a valid category.',
    )
  }
  const isTicket = ['Complaint', 'Maintenance'].includes(b.kind)
  const hours = isTicket ? society.rules.complaints?.hours || 48 : null
  const due = isTicket ? new Date(Date.now() + hours * 3600000) : future ? b.date : null
  const details =
    isTicket && (b.priority || b.location)
      ? {
          priority: b.priority || 'Normal',
          location: b.location ? line(b.location, 'Location', 120) : null,
          updates: [{ at: new Date().toISOString(), actor: actor.login, text: 'Submitted' }],
        }
      : {}
  let reference = null
  if (isTicket && society.modules['26'] === 'Enabled') reference = await ticketRef(db, slug)
  const row = await one(
    db,
    `INSERT INTO resident_records(society,property,person,kind,title,due_at,category_id,reference,details)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [
      slug,
      prop.id,
      actor.id,
      b.kind,
      line(b.title, 'Description', 150),
      due,
      b.category || null,
      reference,
      details,
    ],
  )
  if (isTicket && b.attachment) {
    const file = attachLine(b.attachment)
    await db.query(
      `INSERT INTO ticket_attachments(society,record_id,label,name,mime,content,actor) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [slug, row.id, file.label, file.name, file.mime, file.content, actor.login],
    )
  }
}
export async function command(pool, slug, surface, token, b) {
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const ctx = await context(db, slug, surface, token, true)
    check(ctx.settings.version === b.version, 'Records changed. Refresh and review before saving.', 409)
    if (!ctx.enabled)
      deny(
        ctx.actor.super &&
          (['employee', 'leave', 'assignTask', 'decide'].includes(b.op) || String(b.op).startsWith('org')),
      )
    let result
    if (typeof b.op === 'string' && b.op.startsWith('org')) result = await orgCommand(ctx, b)
    else if (['owner', 'property', 'numbers'].includes(b.op)) result = await register(ctx, b)
    else if (['transfer', 'death', 'departed'].includes(b.op)) {
      if (b.op === 'transfer' && b.mode !== 'primary')
        check(ctx.society.modules['10'] === 'Disabled', 'Apply through Transfers & inheritance.', 409)
      result = await transfer(ctx, b)
    } else if (['family', 'assign', 'renter', 'terminate', 'confirm'].includes(b.op))
      result = await household(ctx, b)
    else if (['role', 'employee', 'leave', 'privileges', 'workLogin'].includes(b.op))
      result = await staff(ctx, b)
    else if (['issueOwner', 'reset', 'change', 'suspend', 'restore'].includes(b.op))
      result = await credential(ctx, b)
    else if (['assignTask', 'decide'].includes(b.op)) result = await task(ctx, b)
    else if (b.op === 'email') result = await requestEmail(ctx, b)
    else if (['pay', 'reviewPayment', 'closeRequest'].includes(b.op)) result = await review(ctx, b)
    else if (['record', 'withdraw'].includes(b.op)) result = await serviceEntry(ctx, b)
    else throw new Invalid('Unknown account operation.', 404)
    await refreshOrg(ctx, b)
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    if (
      b.op.startsWith('org') ||
      [
        'assignTask',
        'decide',
        'terminate',
        'assign',
        'leave',
        'transfer',
        'record',
        'withdraw',
        'closeRequest',
        'suspend',
        'privileges',
        'role',
      ].includes(b.op)
    )
      await db.query('UPDATE societies SET revision=revision+1 WHERE slug=$1', [slug])
    return result || { ok: true }
  })
}

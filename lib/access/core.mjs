import { advance } from '../org/sync.mjs'
import { powers, readOrg, enabledOrg } from '../org/model.mjs'
import { randomBytes } from 'node:crypto'
import { one, digest, hash, matches, authenticate, transaction } from '../data.mjs'
import { check, line } from '../validation.mjs'
import { personnel, active, effective, can } from './policy.mjs'

export const deny = (ok) => check(ok, 'You do not have permission to do that.', 403)
export const uuid = (id) =>
  typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)
export const key = (value) => {
  check(uuid(value), 'Select a valid record.')
  return value
}
export function number(x, min, max) {
  check(Number.isSafeInteger(x) && x >= min && x <= max, `Enter a whole number between ${min} and ${max}.`)
  return x
}
export function dateOnly(v) {
  check(
    typeof v === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    'Enter a valid date.',
  )
  return v
}
export function loginId(v) {
  const value = line(v, 'Login ID', 35)
  check(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(value), 'Use letters, numbers, dots, hyphens or underscores.')
  return value
}
export function emailId(v) {
  const email = line(v, 'Email', 254).toLowerCase()
  check(
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(email),
    'Enter a valid email address.',
  )
  return email
}
export const generate = () => randomBytes(15).toString('base64url')

export async function rows(db, sql, ...args) {
  return (await db.query(sql, args)).rows
}
export async function revoke(db, id) {
  await db.query('DELETE FROM access_sessions WHERE person=$1', [id])
  await db.query('DELETE FROM access_tokens WHERE person=$1', [id])
}
export async function issue(db, id, pass, initial = true) {
  await db.query('UPDATE access_people SET digest=$2,initial=$3,attempts=0,attempted_at=NULL WHERE id=$1', [
    id,
    await digest(pass),
    initial,
  ])
  await revoke(db, id)
}
export async function logWork(ctx, account, event) {
  const { db, actor, slug } = ctx
  if (actor.super && !actor.society) return
  await db.query('INSERT INTO access_audit(society,actor,affected,event) VALUES($1,$2,$3,$4)', [
    slug,
    actor.login,
    account,
    event,
  ])
}
export async function finishDepartures(db, slug) {
  const departed = await rows(
    db,
    `UPDATE access_people SET status='ended'
   WHERE society=$1 AND end_date<=(now() AT TIME ZONE 'Asia/Karachi')::date AND status<>'ended'
   AND kind IN ('administrator','employee') RETURNING id`,
    slug,
  )
  for (const p of departed) {
    await revoke(db, p.id)
    await db.query(
      `WITH changed AS (
     UPDATE work_items SET assigned_to=NULL,escalated=approval
     WHERE society=$1 AND assigned_to=$2 AND resolved_at IS NULL RETURNING id
   ) INSERT INTO work_handover(item,previous) SELECT id,$2 FROM changed`,
      [slug, p.id],
    )
  }
  await advance(db, slug, !!departed.length)
  if (departed.length)
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
}
export async function directory(db, slug) {
  return rows(
    db,
    `SELECT id,kind,login,full_name AS name,status,digest IS NOT NULL AS issued,
   initial,email,verified,job,end_date::text,end_reason,roles,overrides FROM access_people WHERE society=$1
   ORDER BY created_at,login`,
    slug,
  )
}
export async function openSession(pool, slug, surface, input) {
  const error = 'Check your login ID, password and portal.'
  check(
    ['staff', 'resident'].includes(surface) &&
      typeof input.username === 'string' &&
      input.username.length <= 60 &&
      typeof input.password === 'string' &&
      input.password.length <= 256,
    error,
    401,
  )
  const record = await one(
    pool,
    `UPDATE access_people p SET
 attempts=CASE WHEN attempted_at IS NULL OR attempted_at<now()-interval '5 min' THEN 1 ELSE attempts+1 END,
 attempted_at=CASE WHEN attempted_at IS NULL OR attempted_at<now()-interval '5 min' THEN now() ELSE attempted_at END
 WHERE society=$1 AND lower(login)=lower($2) AND (kind IN ('administrator','employee'))=$3
 AND status='active' AND digest IS NOT NULL AND (end_date IS NULL OR end_date>(now() AT TIME ZONE 'Asia/Karachi')::date)
 AND (attempts<8 OR attempted_at<now()-interval '5 min')
 AND EXISTS(SELECT FROM societies WHERE slug=p.society AND modules->>'02'='Enabled') RETURNING id,digest`,
    [slug, input.username.trim(), surface === 'staff'],
  )
  check(record && (await matches(input.password, record.digest)), error, 401)
  if (surface === 'staff') await transaction(pool, (db) => finishDepartures(db, slug))
  const token = randomBytes(32).toString('hex')
  await transaction(pool, async (db) => {
    const ok = await one(
      db,
      `UPDATE access_people SET attempts=0,attempted_at=NULL WHERE id=$1 AND digest=$2 AND status='active' AND lower(login)=lower($3) RETURNING id`,
      [record.id, record.digest, input.username.trim()],
    )
    check(ok, error, 401)
    await db.query('DELETE FROM access_sessions WHERE expires_at<=now()')
    await db.query("INSERT INTO access_sessions VALUES ($1,$2,now()+interval '8 hours')", [
      hash(token),
      record.id,
    ])
  })
  return token
}
export async function context(db, slug, surface, token, write) {
  const invalid = 'Your session has expired. Sign in again.'
  check(token && ['office', 'staff', 'resident'].includes(surface), invalid, 401)
  let actor
  if (surface === 'office') {
    const a = await authenticate(db, token, write)
    check(a, invalid, 401)
    deny(!a.society || a.society === slug)
    actor = { ...a, super: true, login: a.username, name: a.username, kind: 'super' }
  }
  const society = await one(
    db,
    'SELECT slug,profile,modules,features,rules FROM societies WHERE slug=$1' +
      (write ? ' FOR UPDATE' : ''),
    [slug],
  )
  check(society, 'Society unavailable.', 404)
  const enabled = society.modules['02'] === 'Enabled'
  if (!enabled) check(actor?.super, 'Account access is unavailable.', 403)
  const settings = await one(
    db,
    'SELECT * FROM access_settings WHERE society=$1' + (write ? ' FOR UPDATE' : ''),
    [slug],
  )
  check(settings, 'Society not initialized.', 409)
  const people = await directory(db, slug)
  const roles = await rows(db, 'SELECT * FROM access_roles WHERE society=$1 ORDER BY name', slug)
  const org = surface !== 'resident' && enabledOrg(society) ? await readOrg(db, slug) : null
  if (!actor) {
    const row = await one(db, 'SELECT person FROM access_sessions WHERE digest=$1 AND expires_at>now()', [
      hash(token),
    ])
    actor = people.find((p) => p.id === row?.person)
    check(active(actor) && personnel.includes(actor.kind) === (surface === 'staff'), invalid, 401)
    actor = { ...actor, ...powers(org, actor, people, roles) }
  }
  const admin = actor.super || actor.kind === 'administrator' || actor.delegatedAdmin
  const manage = actor.super || (admin && can(actor, 'Manage staff'))
  const residents = actor.super || (admin && can(actor, '02:View'))
  const ctx = {
    db,
    slug,
    surface,
    org,
    settings,
    actor,
    people,
    roles,
    society,
    enabled,
    admin,
    manage,
    residents,
  }
  ctx.find = (id) => {
    const p = people.find((v) => v.id === id)
    check(p, 'Account not found.', 404)
    return p
  }
  ctx.office = (action) => deny(residents && can(actor, '02:' + action))
  ctx.property = async (id) => {
    const p = await one(
      db,
      'SELECT * FROM access_properties WHERE society=$1 AND id=$2 AND retired_at IS NULL',
      [slug, key(id)],
    )
    check(p, 'Property not found.', 404)
    return p
  }
  return ctx
}

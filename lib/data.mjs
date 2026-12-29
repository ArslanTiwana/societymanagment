import pg from 'pg'
import { prismaDatabase } from './prisma.mjs'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { check, password, handle } from './validation.mjs'

export function connection(direct = false) {
  const env = process.env
  const unpooled = env.DATABASE_URL_DIRECT || env.DATABASE_URL_UNPOOLED || env.POSTGRES_URL_NON_POOLING
  const url =
    (direct && unpooled) || env.DATABASE_URL || env.POSTGRES_URL || unpooled || env.POSTGRES_PRISMA_URL
  if (!url) throw Error('No database configured')
  return url
}
export function database() {
  return (globalThis.platformPool ??= prismaDatabase(
    new pg.Pool({
      connectionString: connection(),
      max: 4,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 10000,
      allowExitOnIdle: true,
    }),
  ))
}
export async function transaction(db, work) {
  if (db.transaction) return db.transaction(work)
  // Installation runs multi-statement SQL, including DO blocks, on a dedicated driver connection.
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
export async function one(client, sql, values = []) {
  return (await client.query(sql, values)).rows[0] ?? null
}
export const sessionCookie = 'society_session'
export const hash = (value) => createHash('sha256').update(value).digest('hex')
const derive = (value, salt) =>
  promisify(scrypt)(value, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 })
export async function digest(value) {
  const salt = randomBytes(16).toString('hex')
  return salt + ':' + (await derive(password(value), salt)).toString('hex')
}
export async function matches(value, stored) {
  const [salt, expected] = stored.split(':')
  return timingSafeEqual(await derive(value, salt), Buffer.from(expected, 'hex'))
}
export async function authenticate(db, token, lock = false) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null
  return one(
    db,
    `SELECT a.id,a.society,a.username,a.initial
    FROM administrators a JOIN sessions s ON s.principal=a.id
    WHERE s.digest=$1 AND s.expires_at>now() AND a.retired_at IS NULL
    ${lock ? 'FOR UPDATE OF a' : ''}`,
    [hash(token)],
  )
}
export async function signIn(db, { society = null, username, password: value }) {
  const failure = 'Check your username, password and portal.'
  check(
    typeof username === 'string' &&
      username.length <= 48 &&
      typeof value === 'string' &&
      value.length <= 256 &&
      (society === null || typeof society === 'string'),
    failure,
    401,
  )
  const record = await one(
    db,
    `UPDATE administrators SET
      failures=CASE WHEN first_failure IS NULL OR first_failure < now()-interval '5 min' THEN 1 ELSE failures+1 END,
      first_failure=CASE WHEN first_failure IS NULL OR first_failure < now()-interval '5 min' THEN now() ELSE first_failure END
    WHERE society IS NOT DISTINCT FROM $1 AND lower(username)=lower($2) AND retired_at IS NULL
    AND (failures<8 OR first_failure < now()-interval '5 min') RETURNING id,digest`,
    [society, username.trim()],
  )
  check(record && (await matches(value, record.digest)), failure, 401)
  const token = randomBytes(32).toString('hex')
  await transaction(db, async (c) => {
    const active = await one(
      c,
      `UPDATE administrators SET failures=0,first_failure=NULL
      WHERE id=$1 AND digest=$2 AND retired_at IS NULL RETURNING id`,
      [record.id, record.digest],
    )
    check(active, failure, 401)
    await c.query('DELETE FROM sessions WHERE expires_at<=now()')
    await c.query("INSERT INTO sessions VALUES($1,$2,now()+interval '8 hours')", [hash(token), active.id])
  })
  return token
}
export async function signOut(db, token) {
  if (token) await db.query('DELETE FROM sessions WHERE digest=$1', [hash(token)])
}
export async function changePassword(client, actor, { current, password: value }) {
  const existing = await one(client, 'SELECT digest FROM administrators WHERE id=$1', [actor.id])
  check(
    typeof current === 'string' && current.length <= 256 && (await matches(current, existing.digest)),
    'Current password is incorrect.',
  )
  check(current !== value, 'Choose a different password.')
  return reset(client, actor.id, value)
}
export async function reset(client, id, value, initial = false) {
  await client.query(
    `UPDATE administrators SET digest=$1,failures=0,first_failure=NULL,initial=$3 WHERE id=$2`,
    [await digest(value), id, initial],
  )
  await client.query('DELETE FROM sessions WHERE principal=$1', [id])
}
export async function appoint(client, society, username, secret) {
  return one(
    client,
    `INSERT INTO administrators(society,username,digest) VALUES($1,$2,$3) RETURNING id,username`,
    [society, handle(username), await digest(secret)],
  )
}

import { randomBytes } from 'node:crypto'
import nodemailer from 'nodemailer'
import { hash, one, transaction } from '../data.mjs'
import { check } from '../validation.mjs'
import { deny, emailId, issue } from './core.mjs'

const origin = () =>
  process.env.APP_ORIGIN ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL)
export function mailReady() {
  return Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASSWORD &&
    process.env.MAIL_FROM &&
    origin(),
  )
}
export async function deliver(address, url, purpose) {
  check(mailReady(), 'Email delivery is not configured. Contact the society office.', 503)
  const port = Number(process.env.SMTP_PORT || 465)
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    connectionTimeout: 7000,
    socketTimeout: 10000,
  })
  const label =
    purpose === 'reset'
      ? 'Reset your password'
      : purpose === 'change'
        ? 'Confirm the change of your email address'
        : 'Verify your email address'
  await transport.sendMail({
    from: process.env.MAIL_FROM,
    to: address,
    subject: label,
    text:
      label +
      ' using this link within 30 minutes.\n\n' +
      url +
      '\n\nIf you did not request this, ignore this message.',
  })
}
export async function sendToken(db, slug, p, purpose, to, destination, send = deliver) {
  const token = randomBytes(32).toString('hex')
  const stored = await one(
    db,
    `INSERT INTO access_tokens(digest,person,purpose,destination,expires_at) VALUES($1,$2,$3,$4,now()+interval '30 min')
 ON CONFLICT(person,purpose) DO UPDATE SET digest=EXCLUDED.digest,destination=EXCLUDED.destination,expires_at=EXCLUDED.expires_at,sent_at=now()
 WHERE access_tokens.sent_at<now()-interval '60 seconds' RETURNING person`,
    [hash(token), p.id, purpose, destination],
  )
  if (!stored) {
    check(purpose === 'reset', 'Wait one minute before requesting another email.', 429)
    return
  }
  await send(to, origin() + '/' + slug + '/verify#' + purpose + '/' + token, purpose)
}
export async function requestEmail(ctx, b, send = deliver) {
  const { db, slug, actor } = ctx
  let p = actor
  if (actor.kind !== 'owner') {
    ctx.office('Edit')
    p = ctx.find(b.id)
    deny(p.kind === 'owner' && p.issued)
    check(b.identity === true, 'Confirm the owner’s identity first.')
  }
  const address = emailId(b.email)
  check(!p.verified || address !== p.email, 'This address is already verified.')
  const approve = p.verified && p.id === actor.id
  await db.query('DELETE FROM access_tokens WHERE person=$1 AND purpose=$2', [
    p.id,
    approve ? 'verify' : 'change',
  ])
  await sendToken(db, slug, p, approve ? 'change' : 'verify', approve ? p.email : address, address, send)
}
export async function recovery(pool, slug, b, send = deliver) {
  return transaction(pool, async (db) => {
    const enabled = await one(
      db,
      "SELECT 1 FROM societies WHERE slug=$1 AND modules->>'02'='Enabled' FOR UPDATE",
      [slug],
    )
    deny(enabled)
    if (b.op === 'forgot') {
      check(
        mailReady() || send !== deliver,
        'Email delivery is unavailable. Contact the society office for an identity check.',
        503,
      )
      const p = await one(
        db,
        `SELECT id,email FROM access_people WHERE society=$1 AND kind='owner' AND status='active'
       AND verified AND digest IS NOT NULL AND lower(login)=lower($2)`,
        [slug, String(b.login).slice(0, 48)],
      )
      if (p) await sendToken(db, slug, p, 'reset', p.email, p.email, send)
      return { ok: true }
    }
    check(typeof b.token === 'string' && /^[a-f0-9]{64}$/.test(b.token), 'Invalid link.')
    const row = await one(
      db,
      `DELETE FROM access_tokens t USING access_people p WHERE t.person=p.id AND p.society=$1 AND t.digest=$2
     AND p.status='active' AND t.expires_at>now() RETURNING t.purpose,t.person,t.destination`,
      [slug, hash(b.token)],
    )
    check(row, 'This link is invalid or expired.')
    if (row.purpose === 'reset') await issue(db, row.person, b.password, false)
    if (row.purpose === 'change') {
      await sendToken(db, slug, { id: row.person }, 'verify', row.destination, row.destination, send)
      return { verify: true }
    }
    if (row.purpose === 'verify') {
      await db.query('UPDATE access_people SET email=$1,verified=true WHERE id=$2', [
        row.destination,
        row.person,
      ])
      await db.query('DELETE FROM access_tokens WHERE person=$1', [row.person])
    }
    return { ok: true }
  })
}

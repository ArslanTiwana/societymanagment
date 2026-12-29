import { hash, database } from '../data.mjs'
import { check, slug } from '../validation.mjs'
import { json, body } from '../http.mjs'
import { command, inspect } from './service.mjs'
import { openSession } from './core.mjs'
import { recovery } from './recovery.mjs'

export async function accessApi(req, parts, jar) {
  const [, society, surface, endpoint] = parts
  const name = slug(society)
  check(['resident', 'staff', 'office'].includes(surface) && parts.length <= 4, 'Unknown portal.', 404)
  const cookie = surface === 'office' ? 'society_session' : 'access_' + surface
  const token = jar.get(cookie)?.value
  const db = database()
  if (req.method === 'GET') {
    check(!endpoint)
    const file = new URL(req.url).searchParams.get('agreement')
    const result = await inspect(db, name, surface, token, file)
    if (file)
      return new Response(result, {
        headers: {
          'Cache-Control': 'private, no-store',
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'attachment; filename="agreement.pdf"',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    return json(result)
  }
  check(req.method === 'POST', 'Method not allowed.', 405)
  const b = await body(req, endpoint === 'action' ? 3100000 : 8192)
  if (endpoint === 'login' && surface !== 'office') {
    const fresh = await openSession(db, name, surface, b)
    if (token) await db.query('DELETE FROM access_sessions WHERE digest=$1', [hash(token)])
    jar.set(cookie, fresh, {
      httpOnly: true,
      secure: Boolean(process.env.VERCEL) || new URL(req.url).protocol === 'https:',
      path: '/',
      maxAge: 28800,
      sameSite: 'lax',
    })
    return json({ ok: true })
  }
  if (endpoint === 'logout' && surface !== 'office') {
    if (token) await db.query('DELETE FROM access_sessions WHERE digest=$1', [hash(token)])
    jar.delete(cookie)
    return json({ ok: true })
  }
  if (endpoint === 'recovery' && surface === 'resident') return json(await recovery(db, name, b))
  check(endpoint === 'action', 'Unknown operation.', 404)
  const result = await command(db, name, surface, token, b)
  if (result.signedOut) jar.delete(cookie)
  return json(result)
}

import { accessApi } from '../../../../lib/access/api.mjs'
import { cookies } from 'next/headers'
import { database, signIn, signOut, sessionCookie } from '../../../../lib/data.mjs'
import { mutate, workspace } from '../../../../lib/societies.mjs'
import { body, failure, json } from '../../../../lib/http.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function route(req, ctx) {
  try {
    const path = (await ctx.params).path.join('/')
    const jar = await cookies()
    if (path.startsWith('access/')) return await accessApi(req, path.split('/'), jar)
    const token = jar.get(sessionCookie)?.value
    const db = database()
    if (req.method === 'GET') {
      if (path !== 'workspace') return json({ error: 'Unknown endpoint.' }, 404)
      return json(await workspace(db, token, new URL(req.url).searchParams.get('society')))
    }
    const data = await body(req)
    if (path === 'session' && req.method === 'POST') {
      const fresh = await signIn(db, data)
      if (token) await signOut(db, token)
      jar.set(sessionCookie, fresh, {
        httpOnly: true,
        sameSite: 'lax',
        secure: Boolean(process.env.VERCEL) || new URL(req.url).protocol === 'https:',
        path: '/',
        maxAge: 28800,
      })
      return json({ ok: true })
    }
    if (path === 'session' && req.method === 'DELETE') {
      await signOut(db, token)
      jar.delete(sessionCookie)
      return json({ ok: true })
    }
    if (
      req.method !== (['societies', 'password'].includes(path) || path.endsWith('/work') ? 'POST' : 'PATCH')
    )
      return json({ error: 'Method not allowed.' }, 405)
    const result = await mutate(db, token, path, data)
    if (result.signedOut) jar.delete(sessionCookie)
    return json(result)
  } catch (error) {
    return failure(error)
  }
}
export { route as GET, route as POST, route as DELETE, route as PATCH }

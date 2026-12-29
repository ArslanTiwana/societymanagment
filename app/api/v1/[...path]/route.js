import { bookings } from '../../../../lib/bookings/service.mjs'
import { membership } from '../../../../lib/membership/service.mjs'
import { registry } from '../../../../lib/registry/service.mjs'
import { land } from '../../../../lib/land/service.mjs'
import { dashboard } from '../../../../lib/dashboard/service.mjs'
import { slug } from '../../../../lib/validation.mjs'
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
    if (path.startsWith('registry/') || path.startsWith('membership/') || path.startsWith('bookings/')) {
      const [resource, name, surface, ...extra] = path.split('/')
      const service = { registry, membership, bookings }[resource]
      if (extra.length || !['GET', 'POST'].includes(req.method))
        return json({ error: 'Unknown operation.' }, 404)
      const auth = surface === 'staff' ? jar.get('access_staff')?.value : token
      if (!auth) return json({ error: 'Sign in to continue.' }, 401)
      return json(
        await service(
          db,
          slug(name),
          surface,
          auth,
          Object.fromEntries(new URL(req.url).searchParams),
          req.method === 'POST' ? await body(req, service === membership ? 90000 : 3600000) : null,
        ),
      )
    }
    if (path.startsWith('land/')) {
      const [, name, surface, ...extra] = path.split('/')
      if (extra.length || !['GET', 'POST'].includes(req.method))
        return json({ error: 'Unknown operation.' }, 404)
      const auth = surface === 'staff' ? jar.get('access_staff')?.value : token
      if (!auth) return json({ error: 'Sign in to continue.' }, 401)
      return json(
        await land(
          db,
          slug(name),
          surface,
          auth,
          Object.fromEntries(new URL(req.url).searchParams),
          req.method === 'POST' ? await body(req, 1180000) : null,
        ),
      )
    }
    if (path.startsWith('dashboard/')) {
      const [, name, surface, ...extra] = path.split('/')
      if (extra.length || !['GET', 'POST'].includes(req.method))
        return json({ error: 'Unknown operation.' }, 404)
      const auth = surface === 'staff' ? jar.get('access_staff')?.value : token
      if (!auth) return json({ error: 'Sign in to continue.' }, 401)
      return json(
        await dashboard(
          db,
          slug(name),
          surface,
          auth,
          Object.fromEntries(new URL(req.url).searchParams),
          req.method === 'POST' ? await body(req) : null,
        ),
      )
    }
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

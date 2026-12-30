import { cases } from '../../../../lib/cases/service.mjs'
import { casePaths } from '../../../../lib/catalog.mjs'
import { letterPDF } from '../../../../lib/cases/letter.mjs'
import { bookings } from '../../../../lib/bookings/service.mjs'
import { membership } from '../../../../lib/membership/service.mjs'
import { registry } from '../../../../lib/registry/service.mjs'
import { land } from '../../../../lib/land/service.mjs'
import { dashboard } from '../../../../lib/dashboard/service.mjs'
import { billing } from '../../../../lib/billing/service.mjs'
import { collections } from '../../../../lib/collections/service.mjs'
import { accounting } from '../../../../lib/accounting/service.mjs'
import { complaints } from '../../../../lib/operations/complaints.mjs'
import { workorders } from '../../../../lib/operations/workorders.mjs'
import { assets } from '../../../../lib/operations/assets.mjs'
import { sanitation } from '../../../../lib/operations/sanitation.mjs'
import { water } from '../../../../lib/operations/water.mjs'
import { facilities } from '../../../../lib/operations/facilities.mjs'
import { hr } from '../../../../lib/hr/service.mjs'
import { procurement } from '../../../../lib/procurement/service.mjs'
import { projects } from '../../../../lib/projects/service.mjs'
import { fleet } from '../../../../lib/fleet/service.mjs'
import { legal } from '../../../../lib/legal/service.mjs'
import { inbox } from '../../../../lib/notify/service.mjs'
import { communityHub } from '../../../../lib/community/hub.mjs'
import { reports } from '../../../../lib/reports/service.mjs'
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
    const [moduleName, group, surface, ...extra] = path.split('/')
    const code = Object.keys(casePaths).find((k) => casePaths[k] === moduleName)
    if (code) {
      if (
        extra.length ||
        !['GET', 'POST'].includes(req.method) ||
        !['staff', 'office', 'resident'].includes(surface)
      )
        return json({ error: 'Unknown operation.' }, 404)
      const auth = surface === 'office' ? token : jar.get('access_' + surface)?.value
      if (!auth) return json({ error: 'Sign in to continue.' }, 401)
      const q = req.method === 'GET' ? Object.fromEntries(new URL(req.url).searchParams) : {}
      const result = await cases(
        db,
        slug(group),
        surface,
        auth,
        code,
        q,
        req.method === 'POST' ? await body(req, 3950000) : null,
      )
      if (q.document || q.pdf) {
        const origin =
          process.env.APP_ORIGIN ||
          (process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
            : new URL(req.url).origin)
        const filename = q.document
          ? result.name.replace(/[^a-zA-Z0-9._ -]/g, '_')
          : result.item.reference + '.pdf'
        return new Response(q.document ? result.content : await letterPDF(result, origin), {
          headers: {
            'Content-Type': q.document ? result.mime : 'application/pdf',
            'Content-Disposition': 'attachment; filename="' + filename + '"',
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      }
      return json(result)
    }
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
    if (
      path.startsWith('billing/') ||
      path.startsWith('collections/') ||
      path.startsWith('accounting/')
    ) {
      const [resource, name, surface, ...extra] = path.split('/')
      const service = { billing, collections, accounting }[resource]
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
          req.method === 'POST' ? await body(req) : null,
        ),
      )
    }
    const opResources = {
      complaints,
      workorders,
      assets,
      sanitation,
      water,
      facilities,
      hr,
      procurement,
      projects,
      fleet,
      legal,
      inbox,
      community: communityHub,
      reports,
    }
    const opKey = path.split('/')[0]
    if (Object.hasOwn(opResources, opKey)) {
      const [, name, surface, ...extra] = path.split('/')
      if (extra.length || !['GET', 'POST'].includes(req.method))
        return json({ error: 'Unknown operation.' }, 404)
      const auth =
        surface === 'resident'
          ? jar.get('access_resident')?.value
          : surface === 'staff'
            ? jar.get('access_staff')?.value
            : token
      if (!auth) return json({ error: 'Sign in to continue.' }, 401)
      const q = Object.fromEntries(new URL(req.url).searchParams)
      const service = opResources[opKey]
      const result = await service(
        db,
        slug(name),
        surface,
        auth,
        q,
        req.method === 'POST' ? await body(req, q.attachment ? 5_000_000 : undefined) : null,
      )
      if ((q.attachment || q.pdf) && result?.content) {
        return new Response(result.content, {
          headers: {
            'Content-Type': result.mime,
            'Content-Disposition': 'inline; filename="' + result.name.replace(/"/g, '') + '"',
            'Cache-Control': 'private, no-store',
          },
        })
      }
      return json(result)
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

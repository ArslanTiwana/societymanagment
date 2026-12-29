import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { database, sessionCookie } from '../../lib/data.mjs'
import { inspect } from '../../lib/access/service.mjs'
import { portal } from '../../lib/societies.mjs'
import { Access, SignIn } from './screen'
import './access.css'
export default async function AccessPortal({ slug, surface }) {
  const db = database()
  const profile = await portal(db, slug)
  if (!profile) notFound()
  const token = (await cookies()).get(surface === 'office' ? sessionCookie : 'access_' + surface)?.value
  let initial
  if (surface !== 'verify' && token) {
    try {
      initial = await inspect(db, slug, surface, token)
    } catch (err) {
      if (![401, 403].includes(err.status)) throw err
    }
  }
  if (!initial && surface === 'office') redirect('/' + slug)
  return initial ? (
    <Access initial={initial} surface={surface} />
  ) : (
    <SignIn profile={profile} slug={slug} surface={surface} />
  )
}

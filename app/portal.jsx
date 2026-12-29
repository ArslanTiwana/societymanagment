import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { database, sessionCookie, authenticate } from '../lib/data.mjs'
import { portal, workspace } from '../lib/societies.mjs'
import { Login, Console } from './console'

export default async function Portal({ name = null }) {
  const token = (await cookies()).get(sessionCookie)?.value
  const db = database()
  const identity = await portal(db, name)
  if (!identity) notFound()
  const actor = await authenticate(db, token)
  if (!actor)
    return (
      <>
        <title>{identity.name}</title>
        <Login name={name} profile={identity} />
      </>
    )
  if (actor.society && actor.society !== name) redirect('/' + actor.society)
  const initial = await workspace(db, token, name)
  return <Console initial={initial} />
}

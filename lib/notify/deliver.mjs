import { one } from '../data.mjs'
import { rows } from '../access/core.mjs'

async function enabled(db, slug) {
  const row = await one(db, 'SELECT modules FROM societies WHERE slug=$1', [slug])
  return row?.modules?.['38'] === 'Enabled'
}

async function insert(db, slug, { person, audience, title, body, href, source }) {
  await db.query(
    `INSERT INTO inbox_notifications(society,person,audience,title,body,href,source)
     VALUES($1,$2,$3,$4,$5,$6,$7)`,
    [slug, person || null, audience, title, body, href || '', source],
  )
}

/** Persist in-app notices when module 38 is enabled (D281). No email/SMS. */
export async function deliver(db, slug, {
  ids = [],
  office = false,
  residents = false,
  staff = false,
  title,
  body,
  href = '',
  source,
}) {
  if (!(await enabled(db, slug))) return
  const people = [...new Set(ids.filter((id) => id && id !== 'super'))]
  if (ids.includes('super') || office) await insert(db, slug, { audience: 'office', title, body, href, source })
  for (const person of people)
    await insert(db, slug, { person, audience: 'person', title, body, href, source })
  if (residents) {
    const list = await rows(
      db,
      `SELECT id FROM access_people
       WHERE society=$1 AND status='active' AND kind IN ('owner','family','renter')`,
      slug,
    )
    for (const p of list) await insert(db, slug, { person: p.id, audience: 'person', title, body, href, source })
  }
  if (staff) {
    const list = await rows(
      db,
      `SELECT id FROM access_people
       WHERE society=$1 AND status='active' AND kind IN ('employee','administrator')`,
      slug,
    )
    for (const p of list) await insert(db, slug, { person: p.id, audience: 'person', title, body, href, source })
  }
}

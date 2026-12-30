import { one } from '../data.mjs'

/** FOECHS sample legal case, announcement, poll, listing, lost item and event (idempotent). */
export async function seedLegalCommunity(db) {
  const mark = await one(
    db,
    "INSERT INTO installation_log(name) VALUES('20-foechs-37-39') ON CONFLICT DO NOTHING RETURNING name",
  )
  if (!mark) return
  const s = 'foechs'
  if (!(await one(db, 'SELECT 1 FROM societies WHERE slug=$1', [s]))) return

  await db.query(
    `INSERT INTO legal_cases(society,reference,subject,notes,actor)
     VALUES($1,'LEG-2026-DEMO','Boundary wall dispute · Block A','Sample closed training file.','installer')
     ON CONFLICT (society, reference) DO NOTHING`,
    [s],
  )
  const legal = await one(db, 'SELECT id FROM legal_cases WHERE society=$1 AND reference=$2', [
    s,
    'LEG-2026-DEMO',
  ])
  if (legal) {
    const note = await one(db, 'SELECT 1 FROM legal_updates WHERE society=$1 AND case_id=$2', [s, legal.id])
    if (!note)
      await db.query(`INSERT INTO legal_updates(society,case_id,body,actor) VALUES($1,$2,$3,$4)`, [
        s,
        legal.id,
        'Counsel filed a written statement. Next date to be recorded by the office.',
        'installer',
      ])
  }

  await db.query(
    `INSERT INTO community_posts(society,title,body,actor)
     SELECT $1,'Water tanker hours this week','Tankers will refill Block C between 09:00 and 12:00 Asia/Karachi.','installer'
     WHERE NOT EXISTS (SELECT 1 FROM community_posts WHERE society=$1 AND title='Water tanker hours this week')`,
    [s],
  )
  await db.query(
    `INSERT INTO community_polls(society,title,body,options,actor)
     SELECT $1,'Preferred park lighting hours','Sample poll. Not an election.','["Sunset to 21:00","Sunset to 22:00"]'::jsonb,'installer'
     WHERE NOT EXISTS (SELECT 1 FROM community_polls WHERE society=$1 AND title='Preferred park lighting hours')`,
    [s],
  )

  const home = await one(
    db,
    `SELECT id,holder FROM access_properties WHERE society=$1 AND retired_at IS NULL
     ORDER BY address LIMIT 1`,
    [s],
  )
  if (home) {
    await db.query(
      `INSERT INTO community_listings(society,property,person,kind,title,body)
       SELECT $1,$2,$3,'Rent','Upper floor available (sample)','Listing does not start a tenancy.'
       WHERE NOT EXISTS (SELECT 1 FROM community_listings WHERE society=$1 AND title='Upper floor available (sample)')`,
      [s, home.id, home.holder],
    )
  }
  const person = home?.holder || (await one(db, 'SELECT id FROM access_people WHERE society=$1 LIMIT 1', [s]))?.id
  if (person)
    await db.query(
      `INSERT INTO community_lost(society,person,kind,title,body)
       SELECT $1,$2,'Found','Keys at the gate (sample)','Collected at the main gate office.'
       WHERE NOT EXISTS (SELECT 1 FROM community_lost WHERE society=$1 AND title='Keys at the gate (sample)')`,
      [s, person],
    )

  await db.query(
    `INSERT INTO community_events(society,title,body,venue,starts_on,actor)
     SELECT $1,'Community clean-up (sample)','Invitation does not grant gate access.','Park lawn','2027-03-15','installer'
     WHERE NOT EXISTS (SELECT 1 FROM community_events WHERE society=$1 AND title='Community clean-up (sample)')`,
    [s],
  )
}

import { one } from '../data.mjs'

// Existing holders keep their UUIDs, numbers, credentials and ownership. No identity is inferred.
export async function seedMembership(db) {
  await db.query(`INSERT INTO memberships(id,owner_id,society,name,type,status,created)
 SELECT id,id,society,full_name,'Individual','Approved',created_at FROM access_people WHERE kind='owner'
 ON CONFLICT (id) DO NOTHING`)
  if (
    !(await one(
      db,
      "INSERT INTO installation_log(name) VALUES ('07-membership') ON CONFLICT DO NOTHING RETURNING name",
    ))
  )
    return
  const slug = 'foechs'
  if (!(await one(db, "SELECT 1 FROM societies WHERE slug=$1 AND modules->>'07'='Enabled'", [slug]))) return
  const sample = await one(
    db,
    `SELECT id,submitted_at FROM work_items WHERE society=$1 AND module='07'
 AND snapshots->>'sample'='FO04' AND resolved_at IS NULL AND membership_id IS NULL LIMIT 1`,
    [slug],
  )
  if (sample) {
    const pending = await one(
      db,
      `INSERT INTO memberships(society,name,type,status,id_type,identity,created)
 VALUES($1,'Hina Nadeem','Individual','Pending','Passport','DEMO07001',$2) RETURNING id`,
      [slug, sample.submitted_at],
    )
    await db.query(`UPDATE work_items SET membership_id=$2 WHERE society=$1 AND id=$3`, [
      slug,
      pending.id,
      sample.id,
    ])
    await db.query(
      `INSERT INTO membership_events(society,member,event,note,at) VALUES($1,$2,'Application submitted','FOECHS sample',$3)`,
      [slug, pending.id, sample.submitted_at],
    )
  }
  // Only untouched synthetic FO04 fixtures receive demonstration passport values.
  await db.query(
    `UPDATE memberships m SET id_type='Passport',identity='DEMO04'||substring(a.login,6,1)||upper(left(a.id::text,4))
 FROM access_people a WHERE m.society=$1 AND m.id=a.id AND m.identity IS NULL AND a.digest IS NULL
 AND a.login LIKE ('FO04-_-' || left(a.id::text,4)) AND m.name=ANY($2::text[])`,
    [slug, ['Umair Shah', 'Mehak Ali', 'Kamran Zia', 'Saira Khan', 'Rehan Javed', 'Nida Ahmed']],
  )
  const company = 'Olive Square Trading'
  const owner = await one(
    db,
    `INSERT INTO access_people(society,kind,full_name,login) VALUES($1,'owner',$2,'FO07-001')
 ON CONFLICT DO NOTHING RETURNING id`,
    [slug, company],
  )
  if (owner) {
    const reps = [
      { name: 'Tariq Anwar', idType: 'Passport', identity: 'DEMO07002', role: 'Director' },
      { name: 'Amina Saeed', idType: 'Passport', identity: 'DEMO07003', role: 'Secretary' },
    ]
    await db.query(
      `INSERT INTO memberships(id,owner_id,society,name,type,status,id_type,identity,representatives,approved)
 VALUES($1,$1,$2,$3,'Company','Approved','Registration','DEMOFO07001',$4,now())`,
      [owner.id, slug, company, JSON.stringify(reps)],
    )
    await db.query(
      `INSERT INTO membership_events(society,member,event,note) VALUES($1,$2,'Membership approved','FOECHS sample · FO07-001')`,
      [slug, owner.id],
    )
  }
  // Attach a fictional nominee only to the matching untouched officer-created demo unit.
  const flat = await one(
    db,
    `SELECT a.id AS member,p.id AS property FROM access_properties p
 JOIN access_people a ON a.society=p.society AND p.holder=a.id WHERE p.society=$1
 AND a.login LIKE ('FO04-_-' || left(a.id::text,4)) AND a.digest IS NULL AND p.retired_at IS NULL
 AND p.registry_ref='FO06-FLAT-101'`,
    [slug],
  )
  if (flat) {
    await db.query(`INSERT INTO ownership_nominees(society,member,property,records) VALUES($1,$2,$3,$4)`, [
      slug,
      flat.member,
      flat.property,
      JSON.stringify([{ name: 'Sana Shah', relation: 'Sibling', idType: null, identity: null }]),
    ])
    await db.query(
      `INSERT INTO membership_events(society,member,event,note) VALUES($1,$2,'Nominee recorded','FOECHS sample · Flat 101')`,
      [slug, flat.member],
    )
  }
  await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
}

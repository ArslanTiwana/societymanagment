import { one } from '../data.mjs'
import { memberName, rulesFor } from './title.mjs'

export async function seed(db) {
  const slug = 'foechs'
  if (
    !(await one(
      db,
      "INSERT INTO installation_log(name) VALUES('10-transfers') ON CONFLICT DO NOTHING RETURNING name",
    ))
  )
    return
  const work = await one(
    db,
    `SELECT id,submitted_at FROM work_items WHERE society=$1 AND module='10'
 AND snapshots->>'sample'='FO04' AND resolved_at IS NULL AND case_id IS NULL LIMIT 1`,
    [slug],
  )
  if (!work) return
  const owners = (
    await db.query(
      `SELECT a.id,a.full_name AS name,a.login FROM access_people a JOIN memberships m ON m.society=a.society AND m.id=a.id
 WHERE a.society=$1 AND m.status='Approved' AND a.status='active' AND a.digest IS NULL
 AND m.identity='DEMO04'||substring(a.login,6,1)||upper(left(a.id::text,4))
 AND a.login LIKE ('FO04-_-' || left(a.id::text,4)) ORDER BY a.login`,
      [slug],
    )
  ).rows
  if (owners.length < 2) return
  const [from, to] = owners
  const p = await one(
    db,
    `SELECT id,registry_ref,address,holder,shares FROM access_properties
 WHERE society=$1 AND holder=$2 AND registry_ref='FO06-PLOT-16' AND retired_at IS NULL
 AND NOT inheritance AND shares=jsonb_build_object(holder::text,10000)`,
    [slug, from.id],
  )
  if (!p) return
  const address = p.registry_ref + ' · ' + p.address
  const data = {
    kind: 'Sale',
    rules: rulesFor({}, 'Sale'),
    from: from.id,
    before: { holder: from.id, shares: p.shares, address },
    recipients: [{ id: to.id, share: 10000 }],
    after: { holder: to.id, shares: { [to.id]: 10000 } },
    names: { [from.id]: memberName(from), [to.id]: memberName(to) },
  }
  const history = [
    {
      at: new Date(work.submitted_at).toISOString(),
      actor: 'FOECHS sample',
      event: 'Application submitted at the office',
    },
  ]
  const submitted = await one(
    db,
    `INSERT INTO service_cases(society,module,reference,title,property,applicant,status,data,history,created_at)
 VALUES($1,'10','FO10-001',$2,$3,$4,'Verification',$5,$6,$7) RETURNING id`,
    [slug, 'Sale · ' + address, p.id, from.id, data, JSON.stringify(history), work.submitted_at],
  )
  await db.query(
    "UPDATE work_items SET case_id=$2,title='Transfer documents · FO10-001',block='G' WHERE society=$1 AND id=$3",
    [slug, submitted.id, work.id],
  )
}

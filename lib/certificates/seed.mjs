import { randomBytes } from 'node:crypto'
import { one } from '../data.mjs'
import { today } from '../org/model.mjs'
import { shift } from '../dashboard/options.mjs'
import { builtIns } from './catalog.mjs'

export async function seed(db) {
  if (
    !(await one(
      db,
      "INSERT INTO installation_log(name) VALUES ('11-certificates') ON CONFLICT DO NOTHING RETURNING name",
    ))
  )
    return
  const { rows: plots } = await db.query(`SELECT p.id,p.holder,p.registry_ref,p.address,a.full_name
 FROM access_properties p JOIN access_people a ON a.society=p.society AND a.id=p.holder
 WHERE p.society='foechs' AND a.login LIKE ('FO04-_-'||left(a.id::text,4)) AND a.digest IS NULL AND a.status='active'
 AND p.retired_at IS NULL AND p.registry_ref NOT IN ('FO06-PLOT-14A','FO06-PLOT-16') AND p.shares=jsonb_build_object(p.holder::text,10000)
 ORDER BY p.registry_ref LIMIT 4`)
  for (const [i, p] of plots.entries()) {
    const rules = builtIns.find((t) => t.id === (i % 2 ? 'NOC' : 'ownership'))
    const issued = shift(today(), -[3, 12, 19, 120][i]),
      expires = shift(issued, rules.days - 1)
    const revoked = i === 2,
      at = issued + 'T09:00:00Z',
      revokedAt = revoked ? shift(issued, 4) + 'T09:00:00Z' : null
    const history = [
      { event: 'Application received', actor: 'Sample office', at },
      { event: 'Certificate issued', actor: 'Sample office', at },
    ]
    if (revoked)
      history.push({
        event: 'Certificate revoked · Superseded copy',
        actor: 'Sample office',
        at: revokedAt,
      })
    const purpose = i % 2 ? 'Utility connection' : 'Ownership confirmation'
    const data = {
      type: rules.id,
      rules,
      purpose,
      receipts: [],
      verified: false,
      cleared: [],
      reason: revoked ? 'Superseded copy' : null,
    }
    const letter = {
      title: rules.name,
      body:
        i % 2
          ? 'The society has no objection to the stated purpose.'
          : 'The society confirms the registered ownership shown below.',
      lines: [
        ['Issued to', p.full_name],
        ['Property', p.registry_ref],
        ['Address', p.address],
        ['Purpose', purpose],
      ],
    }
    await db.query(
      `INSERT INTO service_cases(society,module,reference,title,property,applicant,status,data,history,created_at,closed_at,issued,expires,revoked_at,token,letter)
  VALUES('foechs','11',$1,$2,$3,$4,$5,$6,$7,$8,$8,$9,$10,$11,$12,$13) ON CONFLICT DO NOTHING`,
      [
        'FO11-00' + (i + 1),
        rules.name,
        p.id,
        p.holder,
        revoked ? 'Revoked' : 'Issued',
        data,
        JSON.stringify(history),
        at,
        issued,
        expires,
        revokedAt,
        randomBytes(32).toString('hex'),
        letter,
      ],
    )
  }
}

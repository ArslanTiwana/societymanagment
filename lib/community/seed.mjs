import { one } from '../data.mjs'
import { today } from '../org/model.mjs'
import { shift } from '../dashboard/options.mjs'

// Archived examples only. No gate entry, valid permit or emergency number is issued.
export async function seedCommunity(db) {
  if (
    !(await one(
      db,
      "INSERT INTO installation_log(name) VALUES ('12-19-community') ON CONFLICT DO NOTHING RETURNING name",
    ))
  )
    return
  const plot = await one(
    db,
    `SELECT p.id,p.holder,p.address FROM access_properties p JOIN access_people a ON a.id=p.holder AND a.society=p.society
 WHERE p.society='foechs' AND p.retired_at IS NULL AND a.login LIKE ('FO04-_-'||left(a.id::text,4)) AND a.digest IS NULL AND a.status='active' ORDER BY p.registry_ref LIMIT 1`,
  )
  if (!plot) return
  const day = shift(today(), -8),
    at = day + 'T09:00:00Z'
  const samples = [
    [
      '12',
      'Extension',
      'Completed',
      {
        architect: 'Sample architect',
        area: 840,
        floors: 1,
        kind: 'Extension',
        inspections: [{ day, result: 'Inspected', note: 'Final inspection passed' }],
      },
    ],
    ['15', 'DEMO-15', 'Revoked', { plate: 'DEMO15', vehicle: 'Sample sedan', colour: 'Silver', bay: null }],
    [
      '16',
      'Sample gardener',
      'Revoked',
      { name: 'Sample gardener', role: 'Gardener', shift: 'Morning', badge: 'DEMO16', ends: day },
    ],
    [
      '17',
      'Sample visitor',
      'Departed',
      { name: 'Sample visitor', purpose: 'Delivery', starts: day, ends: day, recurring: false },
    ],
    [
      '18',
      'Routine · Sign damage',
      'Resolved',
      {
        category: 'Sign damage',
        location: 'Sample gate',
        priority: 'Routine',
        description: 'Loose sign reported',
        responder: 'Sample patrol',
        internal: true,
      },
    ],
  ]
  for (const [code, title, status, data] of samples) {
    const history = [{ actor: 'Sample office', event: 'FOECHS training example · ' + status, at }]
    await db.query(
      `INSERT INTO service_cases(society,module,reference,title,property,applicant,status,data,history,created_at,closed_at)
 VALUES('foechs',$1,$2,$3,$4,$5,$6,$7,$8,$9,$9) ON CONFLICT DO NOTHING`,
      [
        code,
        'FO' + code + '-DEMO',
        title,
        plot.id,
        plot.holder,
        status,
        JSON.stringify(data),
        JSON.stringify(history),
        at,
      ],
    )
  }
}

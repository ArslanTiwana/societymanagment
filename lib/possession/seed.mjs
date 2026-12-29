import { one } from '../data.mjs'
import { today } from '../org/model.mjs'
import { shift } from '../dashboard/options.mjs'
import { compareArea, fileChecks, propertyChecks } from './area.mjs'
import { letter } from './service.mjs'

export async function seed(db) {
  if (
    !(await one(
      db,
      "INSERT INTO installation_log(name) VALUES('09-possession') ON CONFLICT DO NOTHING RETURNING name",
    ))
  )
    return
  const slug = 'foechs',
    day = today()
  const original = await one(
    db,
    "SELECT 1 FROM societies WHERE slug=$1 AND modules->>'09'='Enabled' AND NOT EXISTS (SELECT FROM service_cases WHERE society=$1 AND module='09')",
    [slug],
  )
  if (!original) return
  const rules = {
    unit: 'sq ft',
    chargeRate: 500,
    refundRate: 500,
    fee: 15000,
    days: 15,
    bills: propertyChecks[0],
    file: fileChecks[0],
    documents: [],
    conditions: ['Original allotment record verified', 'Site boundaries confirmed'],
  }
  await db.query(
    "INSERT INTO service_settings(society,module,config) VALUES ($1,'09',$2) ON CONFLICT DO NOTHING",
    [slug, rules],
  )
  const props = await db.query(
    `SELECT p.id,p.registry_ref,p.address,p.holder,a.login,a.full_name AS name,b.letter
 FROM access_properties p JOIN access_people a ON a.id=p.holder AND a.society=p.society
 LEFT JOIN booking_allotments b ON b.property=p.id AND b.society=p.society
 WHERE p.society=$1 AND p.retired_at IS NULL AND NOT p.inheritance AND p.registry_ref IN ('FO06-PLOT-14A','FO06-PLOT-16')
 AND a.kind='owner' AND a.status='active' AND a.login LIKE ('FO04-_-' || left(a.id::text,4)) AND a.digest IS NULL AND a.full_name='Umair Shah'`,
    [slug],
  )
  for (const p of props.rows) {
    const complete = p.registry_ref === 'FO06-PLOT-14A'
    if (complete && p.letter !== 'FO08-AL-001') continue
    if (!complete && p.letter) continue
    const start = shift(day, -4),
      date = shift(day, -3),
      issued = shift(day, -2)
    const officer = 'Sample office'
    const data = { start, allotment: p.letter || 'FO09-AL-16', rules: { ...rules, fee: 0 }, note: '' }
    const history = [{ event: 'Submitted at office', actor: officer, at: start + 'T04:00:00Z' }]
    if (complete) {
      data.approved = { date: start, officer }
      data.appointment = { date, time: '10:00', place: p.address, officer }
      data.measurement = {
        ...compareArea({ allotted: 2250, measured: 2250 }, rules),
        date,
        surveyor: 'Sample field officer',
      }
      data.clearance = { conditions: rules.conditions, date, officer, owner: p.holder }
      data.handover = { date: issued, reference: 'FO09-SITE-001', recipient: p.name, officer }
      history.push(
        { event: 'Application approved', actor: officer, at: start + 'T07:00:00Z' },
        { event: 'Demarcation completed', actor: officer, at: date + 'T05:00:00Z' },
        { event: 'Clearance confirmed', actor: officer, at: date + 'T06:00:00Z' },
      )
    } else data.reason = 'Submit the revised allotment letter with the updated plot number.'
    history.push({
      event: complete ? 'Physical handover completed' : 'Application rejected',
      actor: officer,
      at: issued + 'T06:00:00Z',
    })
    await db.query(
      `INSERT INTO service_cases(society,module,reference,title,property,applicant,status,data,history,created_at,closed_at,issued,letter)
 VALUES($1,'09',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        slug,
        complete ? 'FO09-001' : 'FO09-002',
        'Possession · ' + p.registry_ref,
        p.id,
        p.holder,
        complete ? 'Handed over' : 'Rejected',
        data,
        JSON.stringify(history),
        history[0].at,
        history.at(-1).at,
        complete ? issued : null,
        complete ? letter(p, p, data) : null,
      ],
    )
  }
}

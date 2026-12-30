import { one } from '../data.mjs'

/** Sample municipal data for FOECHS office UI (idempotent). Assets are not seeded — office staff register them (D271). */
export async function seedOperations(db) {
  const mark = await one(
    db,
    "INSERT INTO installation_log(name) VALUES('15-foechs-ops-v2') ON CONFLICT DO NOTHING RETURNING name",
  )
  if (!mark) return
  const slug = 'foechs'
  if (!(await one(db, 'SELECT 1 FROM societies WHERE slug=$1', [slug]))) return

  const complaint = await one(
    db,
    `SELECT id FROM resident_records WHERE society=$1 AND kind='Complaint' AND title='Low water pressure' LIMIT 1`,
    [slug],
  )
  if (complaint) {
    await db.query(
      `UPDATE resident_records SET reference=COALESCE(reference,$2),
       details=COALESCE(details,'{}'::jsonb) || $3::jsonb
       WHERE id=$1`,
      [
        complaint.id,
        'CMP-2026-DEMO',
        JSON.stringify({
          priority: 'High',
          location: 'Block C · Street 8',
          updates: [{ at: new Date().toISOString(), actor: 'installer', text: 'Ticket opened' }],
        }),
      ],
    )
  }

  await db.query(
    `INSERT INTO sanitation_routes(society,name,area,schedule_days,vehicle,crew)
     VALUES($1,'Sample Block C morning','Block C',$2,'Truck 3',$3)
     ON CONFLICT (society, name) DO NOTHING`,
    [slug, ['Mon', 'Wed', 'Fri'], ['Sanitation crew A']],
  )
  const route = await one(
    db,
    'SELECT id FROM sanitation_routes WHERE society=$1 AND name=$2',
    [slug, 'Sample Block C morning'],
  )
  if (route) {
    await db.query(
      `INSERT INTO sanitation_runs(society,route_id,run_date,status,actor)
       VALUES($1,$2,'2026-01-14','Completed','installer')
       ON CONFLICT (society, route_id, run_date) DO NOTHING`,
      [slug, route.id],
    )
  }

  await db.query(
    `INSERT INTO water_areas(society,name,location) VALUES($1,'Sample Block C supply',$2)
     ON CONFLICT (society, name) DO NOTHING`,
    [slug, JSON.stringify({ block: 'C' })],
  )
  const area = await one(db, 'SELECT id FROM water_areas WHERE society=$1 AND name=$2', [
    slug,
    'Sample Block C supply',
  ])
  if (area) {
    await db.query(
      `INSERT INTO water_schedules(society,area_id,window_label,starts,ends)
       SELECT $1,$2,'Morning','06:00','09:00'
       WHERE NOT EXISTS(SELECT 1 FROM water_schedules WHERE society=$1 AND area_id=$2 AND window_label='Morning')`,
      [slug, area.id],
    )
    await db.query(
      `INSERT INTO water_points(society,area_id,name,kind)
       SELECT $1,$2,'Block C tube well','Tube well'
       WHERE NOT EXISTS(SELECT 1 FROM water_points WHERE society=$1 AND name='Block C tube well')`,
      [slug, area.id],
    )
    await db.query(
      `INSERT INTO tanker_requests(society,area_id,address,status,actor)
       SELECT $1,$2,'Block C · Street 8 · House 12','Requested','installer'
       WHERE NOT EXISTS(SELECT 1 FROM tanker_requests WHERE society=$1 AND address='Block C · Street 8 · House 12')`,
      [slug, area.id],
    )
  }

  await db.query(
    `INSERT INTO shared_facilities(society,name,kind,location,hours)
     VALUES($1,'Sample central playground','Playground',$2,$3)
     ON CONFLICT (society, name) DO NOTHING`,
    [slug, JSON.stringify({ block: 'A' }), JSON.stringify({ open: '08:00', close: '20:00' })],
  )
  const facility = await one(
    db,
    'SELECT id FROM shared_facilities WHERE society=$1 AND name=$2',
    [slug, 'Sample central playground'],
  )
  if (facility) {
    await db.query(
      `INSERT INTO facility_schedules(society,facility_id,task,scheduled_on,actor)
       SELECT $1,$2,'Weekly gardening','2026-01-12','installer'
       WHERE NOT EXISTS(SELECT 1 FROM facility_schedules WHERE society=$1 AND facility_id=$2 AND task='Weekly gardening')`,
      [slug, facility.id],
    )
  }
}
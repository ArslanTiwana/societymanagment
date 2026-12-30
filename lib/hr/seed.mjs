import { one } from '../data.mjs'

/** FOECHS sample HR rows. Does not create work_items or replace the employee registry. */
export async function seedHr(db) {
  const mark = await one(
    db,
    "INSERT INTO installation_log(name) VALUES('16-foechs-hr') ON CONFLICT DO NOTHING RETURNING name",
  )
  if (!mark) return
  const slug = 'foechs'
  if (!(await one(db, 'SELECT 1 FROM societies WHERE slug=$1', [slug]))) return

  const bilal = await one(
    db,
    `SELECT id FROM access_people WHERE society=$1 AND login='EMP-002' AND kind='employee'`,
    [slug],
  )
  const hamza = await one(
    db,
    `SELECT id FROM access_people WHERE society=$1 AND login='EMP-003' AND kind='employee'`,
    [slug],
  )
  if (bilal) {
    await db.query(
      `INSERT INTO hr_profiles(person,society,phone,joined_on,department)
       VALUES($1,$2,'051-0000002','2024-03-01','Maintenance')
       ON CONFLICT (person) DO NOTHING`,
      [bilal.id, slug],
    )
    await db.query(
      `INSERT INTO hr_pay_components(society,person,kind,name,amount_pkr,effective_from,actor)
       SELECT $1,$2,'Salary','Basic salary',85000,'2026-01-01','installer'
       WHERE NOT EXISTS (
         SELECT 1 FROM hr_pay_components WHERE society=$1 AND person=$2 AND name='Basic salary'
       )`,
      [slug, bilal.id],
    )
    await db.query(
      `INSERT INTO hr_pay_components(society,person,kind,name,amount_pkr,effective_from,actor)
       SELECT $1,$2,'Allowance','Transport',5000,'2026-01-01','installer'
       WHERE NOT EXISTS (
         SELECT 1 FROM hr_pay_components WHERE society=$1 AND person=$2 AND name='Transport'
       )`,
      [slug, bilal.id],
    )
  }
  if (hamza) {
    await db.query(
      `INSERT INTO hr_profiles(person,society,joined_on,department)
       VALUES($1,$2,'2025-06-15','Security')
       ON CONFLICT (person) DO NOTHING`,
      [hamza.id, slug],
    )
  }
  await db.query(
    `INSERT INTO hr_shifts(society,name,days,starts,ends)
     VALUES($1,'Day shift',$2,'08:00','16:00')
     ON CONFLICT (society, name) DO NOTHING`,
    [slug, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']],
  )
  await db.query(
    `INSERT INTO hr_applications(society,full_name,position,status,note,actor)
     SELECT $1,'Nadia Hussain','Accounts clerk','Shortlisted','Sample applicant','installer'
     WHERE NOT EXISTS (
       SELECT 1 FROM hr_applications WHERE society=$1 AND full_name='Nadia Hussain'
     )`,
    [slug],
  )
}
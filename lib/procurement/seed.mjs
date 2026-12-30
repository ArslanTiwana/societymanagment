import { one } from '../data.mjs'

/** FOECHS sample vendors, stock, a road project and a collection vehicle (idempotent). */
export async function seedOps33(db) {
  const mark = await one(
    db,
    "INSERT INTO installation_log(name) VALUES('19-foechs-33-35') ON CONFLICT DO NOTHING RETURNING name",
  )
  if (!mark) return
  const s = 'foechs'
  if (!(await one(db, 'SELECT 1 FROM societies WHERE slug=$1', [s]))) return

  await db.query(
    `INSERT INTO vendors(society,name,contact,note,actor)
     VALUES($1,'Sample hardware store','051-0000003','Pipes and fittings','installer')
     ON CONFLICT (society, name) DO NOTHING`,
    [s],
  )
  const vendor = await one(db, 'SELECT id FROM vendors WHERE society=$1 AND name=$2', [
    s,
    'Sample hardware store',
  ])
  if (vendor) {
    const existing = await one(
      db,
      `SELECT 1 FROM purchase_orders WHERE society=$1 AND title='Sample fittings order'`,
      [s],
    )
    if (!existing)
      await db.query(
        `INSERT INTO purchase_orders(society,vendor_id,title,amount_pkr,actor)
         VALUES($1,$2,'Sample fittings order',25000,'installer')`,
        [s, vendor.id],
      )
  }
  await db.query(
    `INSERT INTO inventory_items(society,name,unit,quantity)
     VALUES($1,'GI pipe 1 inch','length',40)
     ON CONFLICT (society, name) DO NOTHING`,
    [s],
  )

  await db.query(
    `INSERT INTO projects(society,name,budget_pkr,actor)
     VALUES($1,'Sample Block C road overlay',500000,'installer')
     ON CONFLICT (society, name) DO NOTHING`,
    [s],
  )
  const project = await one(db, 'SELECT id FROM projects WHERE society=$1 AND name=$2', [
    s,
    'Sample Block C road overlay',
  ])
  if (project) {
    await db.query(
      `INSERT INTO project_contractors(society,project_id,name)
       SELECT $1,$2,'Sample civil contractor'
       WHERE NOT EXISTS (SELECT 1 FROM project_contractors WHERE society=$1 AND project_id=$2 AND name='Sample civil contractor')`,
      [s, project.id],
    )
    await db.query(
      `INSERT INTO project_boq(society,project_id,description,qty,rate_pkr,amount_pkr)
       SELECT $1,$2,'Asphalt overlay m2',100,2000,200000
       WHERE NOT EXISTS (SELECT 1 FROM project_boq WHERE society=$1 AND project_id=$2 AND description='Asphalt overlay m2')`,
      [s, project.id],
    )
    await db.query(
      `INSERT INTO project_milestones(society,project_id,name,due_on)
       SELECT $1,$2,'Base course','2026-03-15'
       WHERE NOT EXISTS (SELECT 1 FROM project_milestones WHERE society=$1 AND project_id=$2 AND name='Base course')`,
      [s, project.id],
    )
  }

  await db.query(
    `INSERT INTO fleet_units(society,kind,name,registration,actor)
     VALUES($1,'Vehicle','Truck 3','ICT-SAN-003','installer')
     ON CONFLICT (society, name) DO NOTHING`,
    [s],
  )
}

import { digest, one } from '../data.mjs'
import { generate } from './core.mjs'

export async function seedAccounts(db) {
  const installed = await one(
    db,
    "INSERT INTO installation_log(name) VALUES('02-foechs') ON CONFLICT DO NOTHING RETURNING name",
  )
  if (!installed) return
  const s = 'foechs'
  if (!(await one(db, 'SELECT 1 FROM societies WHERE slug=$1', [s]))) return
  const role = async (name, permissions) =>
    (
      await one(db, 'INSERT INTO access_roles(society,name,permissions) VALUES($1,$2,$3) RETURNING id', [
        s,
        name,
        JSON.stringify(permissions),
      ])
    ).id
  const records = await role('Resident services', [
    '02:View',
    '02:Create',
    '02:Edit',
    '09:View',
    '26:View',
    '26:Edit',
    'Manage staff',
  ])
  const field = await role('Field operations', [
    '26:View',
    '26:Edit',
    '27:View',
    '27:Edit',
    '28:View',
    '28:Edit',
    '29:View',
    '29:Edit',
    '30:View',
    '30:Edit',
    '31:View',
    '31:Edit',
  ])
  const lead = await role('Office approvals', [
    '09:View',
    '09:Approve',
    '09:Reject',
    '11:View',
    '11:Approve',
    'Reassign work',
  ])
  const person = async (kind, login, name, issued = true, job = null, roles = []) =>
    (
      await one(
        db,
        `INSERT INTO access_people(society,kind,login,full_name,digest,job,roles)
  VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [s, kind, login, name, issued ? await digest(generate()) : null, job, roles],
      )
    ).id
  const malik = await person('owner', '1025', 'Hassan Malik')
  const farah = await person('owner', '2040', 'Farah Shah')
  const asim = await person('owner', '2051', 'Asim Raza', false)
  const family = await person('family', '1025-01', 'Ayesha Malik')
  const renter = await person('renter', '1025-R01', 'Imran Qureshi')
  const second = await person('renter', '1025-R02', 'Noor Karim')
  await person('administrator', 'EMP-001', 'Sara Ahmed', true, 'Office manager', [records, lead])
  await person('employee', 'EMP-002', 'Bilal Rauf', true, 'Maintenance officer', [field])
  await person('employee', 'EMP-003', 'Hamza Khan', false, 'Gate officer')
  const property = async (address, holder, shares) =>
    (
      await one(
        db,
        'INSERT INTO access_properties(society,address,holder,shares) VALUES($1,$2,$3,$4) RETURNING id',
        [s, address, holder, shares],
      )
    ).id
  const house = await property('Block A · Street 3 · House 86', malik, { [malik]: 6000, [farah]: 4000 })
  const plot = await property('Block B · Street 7 · Plot 127', malik, { [malik]: 10000 })
  await property('Block C · Street 8 · House 205', farah, { [farah]: 10000 })
  await property('Block D · Street 2 · House 40', asim, { [asim]: 10000 })
  for (const [prop, id, portion] of [
    [house, family, null],
    [plot, family, null],
    [house, renter, 'Ground floor'],
    [house, second, 'Upper floor'],
  ]) {
    await db.query(
      'INSERT INTO access_links(society,property,person,portion,starts) VALUES($1,$2,$3,$4,$5)',
      [s, prop, id, portion, portion ? '2026-02-01' : null],
    )
  }
  for (const [who, kind, title, charge = 0, paid = 0] of [
    [family, 'Vehicle', 'Car · F-218'],
    [family, 'Domestic staff', 'Gardener · morning shift'],
    [family, 'Invitation', 'Weekend guests'],
    [renter, 'Gate pass', 'Delivery'],
    [renter, 'Complaint', 'Low water pressure'],
    [renter, 'Home visit', 'Plumber'],
    [renter, 'Booking', 'Community hall', 5000, 5000],
    [renter, 'Bill', 'Maintenance · Ground floor', 6500, 2500],
    [second, 'Bill', 'Maintenance · Upper floor', 6500],
    [malik, 'Bill', 'Development charges', 18000],
  ]) {
    const bill = kind === 'Bill'
    await db.query(
      `INSERT INTO resident_records(society,property,person,kind,title,principal,penalty,waived_penalty,charge,paid,payer,portion,due_at,refund_percent)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now()+interval '60 days',$13)`,
      [
        s,
        house,
        who,
        kind,
        title,
        bill ? charge : null,
        0,
        0,
        charge,
        paid,
        bill ? who : null,
        who === renter ? 'Ground floor' : who === second ? 'Upper floor' : null,
        kind === 'Booking' ? 80 : null,
      ],
    )
  }
  await db.query('UPDATE access_settings SET next_number=2052 WHERE society=$1', [s])
}

import { randomUUID } from 'node:crypto'
import { one } from '../data.mjs'
import { today, readOrg } from '../org/model.mjs'
import { rows } from '../access/core.mjs'
import { monthStart, previous, shift } from './options.mjs'

export function readings(sample = false) {
  const values = [91, 85, 68, 87, 46, 76, 65, 94, 42]
  return [25, 15, 10, 15, 10, 5, 5, 10, 5].map((weight, i) => ({
    weight,
    mode: sample && i % 3 === 0 ? 'Automatic' : 'Manual',
    manual: sample ? values[i] : null,
    complete: sample ? values[i] : null,
    planned: sample ? 100 : null,
  }))
}
export async function seedDashboard(db) {
  const slug = 'foechs'
  if (
    !(await one(
      db,
      `INSERT INTO installation_log(name) VALUES('04-foechs') ON CONFLICT DO NOTHING RETURNING name`,
    ))
  )
    return
  const org = await readOrg(db, slug)
  if (!org) return
  const day = today(),
    current = monthStart(day),
    last = previous(day),
    prior = monthStart(last)
  const team = (name) =>
    org.teams.find((t) => t.name === name && t.state === 'Active') ||
    org.teams.find((t) => t.id === org.defaultId)
  await db.query(
    'INSERT INTO infrastructure_readings(society,categories) VALUES($1,$2) ON CONFLICT DO NOTHING',
    [slug, JSON.stringify(readings(true))],
  )
  // Only initialize the original fictional addresses, never user-entered properties.
  const originals = await rows(
    db,
    `SELECT id,address FROM access_properties WHERE society=$1 AND facts='{}'`,
    slug,
  )
  const fixtures = [
    ['Block A · Street 3 · House 86', { confirmed: true, occupied: 2, portions: 3 }],
    ['Block B · Street 7 · Plot 127', { awaiting: true }],
    ['Block C · Street 8 · House 205', { certificate: true, occupied: 1, portions: 1 }],
    ['Block D · Street 2 · House 40', { building: true }],
  ]
  for (const [address, details] of fixtures) {
    const item = originals.find((p) => p.address === address)
    if (item)
      await db.query('UPDATE access_properties SET facts=$2 WHERE id=$1', [
        item.id,
        { type: 'Residential', size: '10 marla', ...details },
      ])
  }
  const samples = []
  const names = ['Umair Shah', 'Mehak Ali', 'Kamran Zia', 'Saira Khan', 'Rehan Javed', 'Nida Ahmed']
  for (let i = 0; i < names.length; i++) {
    const id = randomUUID()
    await db.query(
      `INSERT INTO access_people(id,society,kind,full_name,login) VALUES($1,$2,'owner',$3,$4)`,
      [id, slug, names[i], 'FO04-' + (i + 1) + '-' + id.slice(0, 4)],
    )
    for (let k = 0; k < 2; k++) {
      const n = i * 2 + k,
        block = 'BCEF'[n % 4],
        type = n === 8 || n === 9 ? 'Commercial' : 'Residential'
      const address =
        'Block ' +
        block +
        ' · Street ' +
        (5 + n) +
        ' · ' +
        (n === 4 || n === 7 ? 'Plot ' : type === 'Commercial' ? 'Shop ' : 'House ') +
        (301 + n)
      const facts = {
        type,
        size: ['5 marla', '10 marla', '1 kanal'][n % 3],
        sector: n % 2 ? 'East' : 'West',
        awaiting: n === 7,
        confirmed: ![4, 6, 7].includes(n),
        certificate: n === 0,
        building: n === 6,
        portions: n === 3 ? 2 : 1,
        occupied: [1, 1, 0, 2, 0, 1, 0, 0, 1, 0, 1, 1][n],
      }
      const p = await one(
        db,
        `INSERT INTO access_properties(society,address,holder,shares,facts) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id`,
        [slug, address, id, { [id]: 10000 }, facts],
      )
      if (p) samples.push({ property: p.id, holder: id })
    }
  }
  const bills = [],
    payments = []
  let serial = 0
  for (const [i, prop] of samples.entries()) {
    for (let offset = 5; offset >= 0; offset--) {
      let start = current
      for (let j = 0; j < offset; j++) start = monthStart(previous(start))
      const id = randomUUID(),
        charge = [6500, 9100, 12500, 16500][i % 4] + offset * 1000,
        date = shift(start, 1 + ((i * 7 + offset) % 25))
      const due = shift(start, 14),
        amount =
          offset > 1 && i !== 5 ? charge : i % 5 === 0 ? 0 : i % 4 === 0 ? Math.floor(charge / 2) : charge
      const pending = offset === 0 && i === 5
      const paid = date <= day && !pending ? amount : 0
      bills.push({
        id,
        ...prop,
        charge,
        paid,
        start,
        due,
        title:
          ['Maintenance', 'Security', 'Development', 'Water supply'][i % 4] + ' · ' + start.slice(0, 7),
      })
      if (paid || pending)
        payments.push({
          id,
          person: prop.holder,
          amount: pending ? charge : paid,
          reference: 'FO04-' + ++serial,
          date: pending ? day : date,
          status: pending ? 'Pending' : 'Verified',
          channel: i % 4 ? 'Bank' : 'Cash',
        })
    }
  }
  await db.query(
    `INSERT INTO resident_records(id,society,property,person,kind,title,status,principal,penalty,waived_penalty,charge,paid,payer,due_at,issued_on)
 SELECT id,$1,property,holder,'Bill',title,CASE WHEN paid=charge THEN 'Paid' ELSE 'Open' END,charge,0,0,charge,paid,holder,(due+time '23:59') AT TIME ZONE 'Asia/Karachi',start
 FROM jsonb_to_recordset($2) AS x(id uuid,property uuid,holder uuid,title text,charge int,paid int,due date,start date)`,
    [slug, JSON.stringify(bills)],
  )
  await db.query(
    `INSERT INTO access_payments(society,bill,person,amount,reference,status,paid_on,submitted_at,reviewed_at,reviewed_by,channel)
 SELECT $1,id,person,amount,reference,status,date,date::timestamp AT TIME ZONE 'Asia/Karachi',CASE WHEN status='Verified' THEN date::timestamp AT TIME ZONE 'Asia/Karachi' END,CASE WHEN status='Verified' THEN 'FOECHS sample' END,channel
 FROM jsonb_to_recordset($2) AS x(id uuid,person uuid,amount int,reference text,status text,date date,channel text)`,
    [slug, JSON.stringify(payments)],
  )
  for (const [i, b] of bills
    .filter((b) => b.paid < b.charge)
    .slice(0, 3)
    .entries())
    await db.query(
      "INSERT INTO collection_cases(society,bill,effective,stage,actor) VALUES($1,$2,$3,$4,'FOECHS sample')",
      [slug, b.id, b.start, i ? 'Recovery' : 'Installment'],
    )
  const activity = []
  const add = (effective, kind, description, amount, account, department) =>
    activity.push({
      effective,
      kind,
      description,
      amount,
      account,
      department: department ? team(department).id : null,
    })
  let start = current
  for (let n = 0; n < 6; n++) {
    add(start, 'Budget', 'Monthly operations', 134000, null)
    add(start, 'Income', 'Community centre hire', 36000 - n * 2100, 'Bank', 'Resident Services')
    add(start, 'Expense', 'Gate operations', 23000 + n * 1600, 'Cash', 'Security')
    add(start, 'Expense', 'Street repairs', 29000 - n * 1800, 'Bank', 'Maintenance')
    start = monthStart(previous(start))
  }
  add(start, 'Opening balance', 'Office cash', 270000, 'Cash')
  add(start, 'Opening balance', 'Current account', 820000, 'Bank')
  add(prior, 'Vendor invoice', 'Pump repairs', 42000, null, 'Water Supply')
  add(current, 'Vendor payment', 'Pump repairs', 17000, 'Bank', 'Water Supply')
  await db.query(
    `INSERT INTO financial_activity(society,effective,kind,description,amount,account,department,actor)
 SELECT $1,effective,kind,description,amount,account,department,'FOECHS sample' FROM jsonb_to_recordset($2) AS x(effective date,kind text,description text,amount int,account text,department uuid)`,
    [slug, JSON.stringify(activity)],
  )
  const cases = [
    ['07', 'Membership application', 'Membership & Transfers', 'C'],
    ['10', 'Transfer documents', 'Membership & Transfers', 'B'],
    ['12', 'Building plan review', 'Engineering & Development', 'D'],
    ['22', 'Water connection', 'Water Supply', 'F'],
    ['24', 'Streetlight repair funds', 'Accounts & Finance', 'C'],
    ['32', 'Staff leave request', 'General Administration', ''],
    ['33', 'Pump motor purchase', 'Accounts & Finance', 'B'],
    ['26', 'Pump 2 offline', 'Water Supply', 'C'],
    ['26', 'Damaged footpath', 'Engineering & Development', 'B'],
    ['26', 'Drainage blockage', 'Maintenance', 'D'],
    ['26', 'Streetlight restored', 'Maintenance', 'C'],
    ['27', 'Inspect switchboard', 'Maintenance', 'E'],
  ]
  for (const [i, [module, title, name, block]] of cases.entries()) {
    const d = team(name),
      approval = i < 7,
      closed = i === 10
    const job = await one(
      db,
      `INSERT INTO work_items(society,module,title,block,department_id,department,approval,escalated,routing,stage,snapshots,submitted_at,resolved_at,resolution)
 SELECT $1,$2,$3,$4,$5,$6,$7,$7,$8,$9,$10,now()-interval '1 hour' * $11,CASE WHEN $12 THEN now()-interval '2 hours' END,CASE WHEN $12 THEN 'Repair verified' END
 FROM societies WHERE slug=$1 AND modules->>$2='Enabled' RETURNING id`,
      [
        slug,
        module,
        title + (block ? ' · Block ' + block : ''),
        block || null,
        d.id,
        d.name,
        approval,
        {
          steps: approval ? ['Society Super Admin'] : [],
          index: 0,
          category: title,
          decisions: [],
          amount: i === 4 ? 32000 : i === 6 ? 47000 : 0,
        },
        i === 7 ? 'In progress' : 'Open',
        { sample: 'FO04', complaints: { hours: 48 } },
        closed ? 20 : i === 7 ? 74 : i === 8 ? 55 : 26,
        closed,
      ],
    )
    if (i === 7 && job)
      await db.query(
        `INSERT INTO dashboard_notices(society,title,message,module,critical,work_id,actor) VALUES($1,'Water outage in Block C','Pump 2 is offline. Water supply is interrupted.','26',true,$2,'FOECHS sample')`,
        [slug, job.id],
      )
  }
}

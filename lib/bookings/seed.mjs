import { one } from '../data.mjs'
import { today } from '../org/model.mjs'
import { shift } from '../dashboard/options.mjs'
import { scheduleFor } from './terms.mjs'

export async function seedBookings(db) {
  if (
    !(await one(
      db,
      "INSERT INTO installation_log(name) VALUES ('08-bookings') ON CONFLICT DO NOTHING RETURNING name",
    ))
  )
    return
  const slug = 'foechs'
  if (
    !(await one(
      db,
      `SELECT 1 FROM societies WHERE slug=$1 AND modules->>'08'='Enabled'
    AND NOT EXISTS (SELECT 1 FROM booking_plans WHERE society=$1)`,
      [slug],
    ))
  )
    return

  // Use only the synthetic members from the dashboard and membership fixtures.
  const { rows: owners } = await db.query(
    `SELECT m.id,m.name,a.login FROM memberships m
    JOIN access_people a ON a.society=m.society AND a.id=m.owner_id AND m.id=a.id
    WHERE a.society=$1 AND a.kind='owner' AND a.status='active' AND a.digest IS NULL
      AND m.status='Approved' AND m.name=ANY($2::text[])
      AND a.login LIKE ('FO04-_-' || left(a.id::text,4))
      AND m.identity='DEMO04'||substring(a.login,6,1)||upper(left(a.id::text,4))
    ORDER BY a.login`,
    [slug, ['Umair Shah', 'Mehak Ali', 'Kamran Zia', 'Saira Khan', 'Rehan Javed', 'Nida Ahmed']],
  )
  if (owners.length < 3) return
  const plot = await one(
    db,
    `SELECT id,address,registry_ref FROM access_properties
    WHERE society=$1 AND holder=$2 AND registry_ref='FO06-PLOT-14A' AND registry_class='Plot'
      AND retired_at IS NULL AND NOT inheritance AND shares=jsonb_build_object(holder::text,10000)
      AND facts->>'type'='Residential' AND facts->>'size'='10 marla'
      AND NOT COALESCE((facts->>'building')::boolean,false)
      AND NOT COALESCE((facts->>'certificate')::boolean,false)
      AND NOT COALESCE((facts->>'confirmed')::boolean,false)
      AND COALESCE((facts->>'occupied')::int,0)=0`,
    [slug, owners[0].id],
  )
  const day = today()
  async function plan(size, terms) {
    const name = 'Residential · ' + size
    const { id } = await one(
      db,
      'INSERT INTO booking_plans(society,name,terms) VALUES ($1,$2,$3) RETURNING id',
      [slug, name, terms],
    )
    return { id, size, terms: { name, ...terms } }
  }
  const small = await plan('5 marla', {
    total: 3000000,
    down: 600000,
    count: 12,
    interval: 1,
    grace: 7,
    late: 2500,
  })
  const medium = await plan('10 marla', {
    total: 6000000,
    down: 1500000,
    count: 3,
    interval: 3,
    grace: 10,
    late: 10000,
  })
  const large = await plan('1 kanal', {
    total: 12000000,
    down: 3000000,
    count: 12,
    interval: 3,
    grace: 10,
    late: 15000,
  })

  async function book(number, template, holder, age, { previous, allotted = false } = {}) {
    const reference = 'FO08-' + number
    const booked = shift(day, -age)
    const rows = scheduleFor(template.terms, booked)
    const { id } = await one(
      db,
      `INSERT INTO booking_files
      (society,reference,ref_key,holder,booked,category,size,plan_id,plan,original,schedule,status)
      VALUES ($1,$2,$3,$4,$5,'Residential',$6,$7,$8,$9,$9,$10) RETURNING id`,
      [
        slug,
        reference,
        reference.toLowerCase(),
        holder.id,
        booked,
        template.size,
        template.id,
        template.terms,
        JSON.stringify(rows),
        allotted ? 'Allotted' : 'Booked',
      ],
    )
    async function ownership(owner, since, ref) {
      await db.query(
        'INSERT INTO booking_holders(society,file_id,holder,since,reference) VALUES ($1,$2,$3,$4,$5)',
        [slug, id, owner.id, since, ref],
      )
    }
    await ownership(previous || holder, booked, reference)
    const transferred = previous && shift(rows[2].due, 1)
    if (previous) await ownership(holder, transferred, 'FO08-TR-' + number)
    async function pay(index, channel, offset = 0, partialAmount) {
      const paidOn = shift(rows[index].due, offset)
      const late = offset > template.terms.grace ? template.terms.late : 0
      const amount = partialAmount ?? rows[index].amount + late
      const payer = transferred && paidOn < transferred ? previous : holder
      const receipt = 'FO08-PAY-' + number + '-' + index
      await db.query(
        `INSERT INTO booking_payments
        (society,file_id,installment,payer,reference,ref_key,channel,amount,paid_on)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [slug, id, index, payer.id, receipt, receipt.toLowerCase(), channel, amount, paidOn],
      )
    }
    return { id, pay }
  }

  const settled = await book('001', medium, owners[0], 300, {
    previous: owners[1],
    allotted: Boolean(plot),
  })
  for (const index of [0, 1, 2, 3]) await settled.pay(index, 'Bank')
  if (plot) {
    const { name, login } = owners[0]
    await db.query(
      `INSERT INTO booking_allotments
      (society,file_id,property,method,decision,allotted,letter,snapshot)
      VALUES ($1,$2,$3,'External ballot','FO08-BALLOT-01',$4,'FO08-AL-001',$5)`,
      [
        slug,
        settled.id,
        plot.id,
        shift(day, -5),
        { name, login, address: plot.address, plotReference: plot.registry_ref },
      ],
    )
  }
  const current = await book('002', large, owners[0], 38)
  await current.pay(0, 'Cheque')
  const partial = await book('003', small, owners[2], 52)
  await partial.pay(0, 'Bank')
  await partial.pay(1, 'Cash', 0, 75000)
  const late = await book('004', small, owners[1], 49)
  await late.pay(0, 'Bank')
  await late.pay(1, 'Wallet', small.terms.grace + 1)
  await book('005', medium, owners[3] || owners[2], 0)
  await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
}

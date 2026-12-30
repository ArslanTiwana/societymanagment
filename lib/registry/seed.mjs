import { one, digest } from '../data.mjs'
import { rows, generate } from '../access/core.mjs'
import { addressOf, withLevels } from '../land/location.mjs'
import { today } from '../org/model.mjs'
import { randomUUID } from 'node:crypto'
import { record } from './model.mjs'

// Only use the fictional FOECHS owners created by the dashboard fixture.
export async function seedRegistry(db) {
  if (
    !(await one(
      db,
      "INSERT INTO installation_log(name) VALUES ('06-registry') ON CONFLICT DO NOTHING RETURNING name",
    ))
  )
    return
  const slug = 'foechs',
    ctx = { slug, db, actor: { login: 'Sample data' } }
  const society = await one(db, 'SELECT rules FROM societies WHERE slug=$1', [slug])
  if (!society) return
  const owners = await rows(
    db,
    "SELECT id,login FROM access_people WHERE society=$1 AND kind='owner' AND login LIKE ('FO04-_-' || left(id::text,4)) AND digest IS NULL AND status='active' ORDER BY login",
    slug,
  )
  if (owners.length < 3) return
  const order = society.rules.properties.levels
  const common = { Sector: 'East', Block: 'G', Street: '18' }
  const place = (name) =>
    Object.fromEntries(order.map((k) => [k, k === 'Property' ? name : common[k] || '']))
  const name = 'Olive Court'
  const existing = await one(
    db,
    `SELECT 1 FROM access_properties WHERE society=$1 AND (registry_ref LIKE 'FO06-%' OR address ILIKE '%Olive Court%' OR address=ANY($2::text[]))`,
    [slug, ['14', '15', '14A', '14B', '16'].map((n) => addressOf(place('Plot ' + n), order))],
  )
  if (
    existing ||
    (await one(
      db,
      "SELECT 1 FROM registry_buildings WHERE society=$1 AND (lower(reference)='oc-01' OR name=$2)",
      [slug, name],
    ))
  )
    return
  const block = await one(
    db,
    "INSERT INTO registry_buildings(society,reference,name,location) VALUES($1,'OC-01',$2,$3) RETURNING id",
    [slug, name, place(name)],
  )
  async function add(label, owner, size, unit = false, retired = false) {
    const id = randomUUID(),
      location = place(unit ? name + ' · ' + label : label)
    const kind = label.split(' ')[0]
    const facts = withLevels(
      {
        type: kind === 'Shop' ? 'Commercial' : 'Residential',
        size,
        portions: 1,
        occupied: unit ? Number(kind === 'Flat') : null,
        confirmed: unit,
      },
      location,
      order,
    )
    await db.query(
      `INSERT INTO access_properties(id,society,registry_ref,registry_class,address,location,holder,shares,facts,building_id,unit_label,floor_label,retired_at)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CASE WHEN $13 THEN now() END)`,
      [
        id,
        slug,
        'FO06-' + label.replace(' ', '-').toUpperCase(),
        kind,
        addressOf(location, order),
        location,
        owner.id,
        { [owner.id]: 10000 },
        facts,
        unit ? block.id : null,
        unit ? label : null,
        unit ? (kind === 'Shop' ? 'Ground' : '1') : null,
        retired,
      ],
    )
    return id
  }
  const unit = await add('Flat 101', owners[0], '1,150 sq ft', true)
  const other = await add('Flat 102', owners[1], '950 sq ft', true)
  const shop = await add('Shop 01', owners[2], '420 sq ft', true)
  const original = await add('Plot 14', owners[0], '1 kanal', false, true)
  const neighbour = await add('Plot 15', owners[0], '10 marla', false, true)
  const a = await add('Plot 14A', owners[0], '10 marla')
  const b = await add('Plot 14B', owners[0], '10 marla', false, true)
  const merged = await add('Plot 16', owners[0], '1 kanal')
  await record(
    ctx,
    'Property registered',
    [],
    [unit, other, shop, original, neighbour],
    'FOECHS sample records',
  )
  await record(ctx, 'Subdivision', [original], [a, b], 'Sample approval · SD-014')
  await record(ctx, 'Amalgamation', [b, neighbour], [merged], 'Sample approval · AM-016')
  const tenant = await one(
    db,
    `INSERT INTO access_people(society,kind,login,full_name,digest)
 VALUES($1,'renter',$2,'Sana Iqbal',$3) ON CONFLICT DO NOTHING RETURNING id`,
    [slug, owners[0].login + '-R01', await digest(generate())],
  )
  if (tenant)
    await db.query('INSERT INTO access_links(society,property,person,starts) VALUES($1,$2,$3,$4)', [
      slug,
      unit,
      tenant.id,
      today(),
    ])
  for (const [id, payer, amount] of [
    [unit, tenant?.id || owners[0].id, 4200],
    [other, owners[1].id, 3500],
    [shop, owners[2].id, 2800],
  ]) {
    await db.query(
      `INSERT INTO resident_records(society,property,person,kind,title,principal,penalty,waived_penalty,charge,payer,due_at)
 VALUES($1,$2,$3,'Bill','Maintenance · Olive Court',$4,0,0,$4,$3,now()+interval '14 days')`,
      [slug, id, payer, amount],
    )
  }
  await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
  await db.query('UPDATE land_settings SET version=version+1 WHERE society=$1', [slug])
}

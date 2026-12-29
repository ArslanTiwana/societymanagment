import { one } from '../data.mjs'
import { rows } from '../access/core.mjs'
import { readdress } from './location.mjs'

// A local illustration, never a survey or an uploaded official plan.
export async function seedLand(db) {
  if (
    !(await one(
      db,
      "INSERT INTO installation_log(name) VALUES('05-land') ON CONFLICT DO NOTHING RETURNING name",
    ))
  )
    return
  for (const s of await rows(db, 'SELECT slug,rules FROM societies')) {
    await readdress(db, s.slug, s.rules.properties.levels)
  }
  const slug = 'foechs'
  if (!(await one(db, 'SELECT slug FROM societies WHERE slug=$1', [slug]))) return
  const props = await rows(db, 'SELECT id,location FROM access_properties WHERE society=$1', slug)
  const shapes = []
  const add = (kind, name, points, opts = {}) => shapes.push({ kind, name, points, ...opts })
  const rect = (x, y, w, h, c = 5) => [
    [x + c, y],
    [x + w - c, y],
    [x + w, y + c],
    [x + w, y + h - c],
    [x + w - c, y + h],
    [x + c, y + h],
    [x, y + h - c],
    [x, y + c],
  ]
  const ellipse = (x, y, w, h) =>
    Array.from({ length: 32 }, (_, i) => [
      Math.round(x + Math.cos((i * Math.PI) / 16) * w),
      Math.round(y + Math.sin((i * Math.PI) / 16) * h),
    ])
  const road = (name, points, width = 22) => add('Road', name, points, { width })
  add('Boundary', 'FOECHS · Illustrative layout', [
    [61, 96],
    [107, 50],
    [941, 50],
    [1112, 132],
    [1150, 230],
    [1150, 632],
    [1063, 733],
    [121, 733],
    [61, 673],
  ])
  add('Park', 'Lake gardens', [
    [929, 119],
    [1081, 190],
    [1113, 252],
    [1113, 480],
    [928, 480],
  ])
  add('Water', 'Lake', [
    [957, 180],
    [1007, 187],
    [1061, 216],
    [1080, 247],
    [1084, 258],
    [1067, 276],
    [1044, 278],
    [1024, 265],
    [1013, 249],
    [1007, 243],
    [973, 225],
    [953, 202],
  ])
  add('Facility', 'Community hall', rect(935, 516, 171, 75))
  add('Facility', 'Society office', rect(935, 609, 136, 73))
  add('Facility', 'Mosque', rect(104, 117, 132, 106))
  add('Park', 'West garden', rect(104, 244, 132, 109))
  add('Park', 'Sports park', rect(104, 438, 132, 221))
  const blocks = [
    [86, 127, 301, 305],
    [205, 302, 306, 310],
    [309, 303, 307, 311],
    [40, 304, 308, 312],
  ]
  const names = ['North West', 'North East', 'South West', 'South East']
  for (let i = 0; i < 4; i++) {
    const x = i % 2 ? 620 : 282,
      y = i > 1 ? 434 : 118
    const owners = [
      { name: 'Sample vendor ' + (i + 1), share: '100%', from: '2001-01-01', to: '2015-04-10' },
      { name: 'FOECHS · Sample', share: '100%', from: '2015-04-10', to: '' },
    ]
    const disputes =
      i === 1
        ? [
            {
              reference: 'DEMO-11',
              party: 'Sample claimant',
              status: 'Open',
              date: '2026-08-10',
              notes: 'Illustrative boundary review',
            },
          ]
        : []
    const parcel = await one(
      db,
      `INSERT INTO land_parcels(society,mouza,khasra,khewat,khatooni,area,notes,acquisition,owners,disputes)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [
        slug,
        'Sample ' + (i < 2 ? 'North' : 'South'),
        411 + i + '/2',
        String(82 + i),
        String(141 + i),
        '8 kanal',
        'Illustration only',
        {
          seller: owners[0].name,
          date: '2015-04-10',
          deed: 'DEMO-' + (201 + i),
          mutation: 'M-' + (76 + i),
          price: 4100000 + i * 200000,
        },
        JSON.stringify(owners),
        JSON.stringify(disputes),
      ],
    )
    add('Parcel', names[i], rect(x - 6, y - 6, 275, 251), { parcel: parcel.id })
    for (const [j, num] of blocks[i].entries()) {
      const p = props.find(
        (p) =>
          p.location.Property?.match(/^(House|Shop|Plot) (\d+)$/)?.[2] === String(num) &&
          p.location.Block === ({ 86: 'A', 127: 'B', 205: 'C', 40: 'D' }[num] || 'BCEF'[(num - 301) % 4]),
      )
      if (!p) continue
      const px = x + (j % 2) * 134,
        py = y + (j > 1 ? 122 : 0)
      add('Plot', p.location.Property, rect(px, py, 129, 117, 6), { property: p.id })
      await db.query('INSERT INTO land_links VALUES($1,$2,$3)', [slug, parcel.id, p.id])
    }
  }
  road(
    'Ring Road',
    [
      [100, 94],
      [905, 94],
      [905, 690],
      [119, 690],
      [83, 654],
      [83, 115],
      [100, 94],
    ],
    20,
  )
  road(
    'West Link',
    [
      [258, 96],
      [258, 690],
    ],
    22,
  )
  road(
    'Grand Avenue',
    [
      [21, 395],
      [905, 395],
    ],
    48,
  )
  road(
    'Central Boulevard',
    [
      [582, 95],
      [582, 779],
    ],
    46,
  )
  road(
    'Lake Drive',
    [
      [907, 497],
      [1127, 497],
    ],
    17,
  )
  add('Park', 'Central island', ellipse(582, 395, 20, 20))
  add('Label', 'GRAND AVENUE', [[394, 395]])
  add('Label', 'EAST AVENUE', [[755, 395]])
  add('Label', 'GATE 01', [[171, 395]])
  add('Label', 'MAIN GATE', [[582, 720]])
  await db.query(
    `INSERT INTO land_features(society,kind,name,points,width,property,parcel)
 SELECT $1,kind,name,points,coalesce(width,18),property,parcel FROM jsonb_to_recordset($2) AS x(kind text,name text,points jsonb,width int,property uuid,parcel uuid)`,
    [slug, JSON.stringify(shapes)],
  )
}

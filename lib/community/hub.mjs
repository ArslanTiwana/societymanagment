import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows, dateOnly } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { check, line } from '../validation.mjs'
import { rights, guardModule } from '../operations/shared.mjs'
import { deliver } from '../notify/deliver.mjs'

const CODE = '39'

function feature(ctx, name) {
  return ctx.society.features?.[CODE]?.[name]
}

async function linkedProperty(ctx, propertyId) {
  const { db, slug, actor, surface } = ctx
  const prop = await one(
    db,
    'SELECT * FROM access_properties WHERE society=$1 AND id=$2 AND retired_at IS NULL',
    [slug, key(propertyId)],
  )
  check(prop, 'Property not found.', 404)
  if (surface !== 'resident') return prop
  const link = await one(
    db,
    `SELECT 1 FROM access_links WHERE person=$1 AND property=$2 AND state IN ('active','vacated')`,
    [actor.id, prop.id],
  )
  deny(link || prop.holder === actor.id)
  return prop
}

async function workspace(ctx) {
  const { db, slug, actor, surface } = ctx
  const office = surface !== 'resident'
  const listings = await rows(
    db,
    `SELECT l.*,p.address,u.full_name AS person_name
     FROM community_listings l
     JOIN access_properties p ON p.id=l.property
     JOIN access_people u ON u.id=l.person
     WHERE l.society=$1 ${office ? '' : "AND l.status='Open'"}
     ORDER BY l.created_at DESC`,
    slug,
  )
  const feedback = office
    ? await rows(
        db,
        `SELECT f.*,u.full_name AS person_name FROM community_feedback f
         JOIN access_people u ON u.id=f.person WHERE f.society=$1 ORDER BY f.created_at DESC LIMIT 200`,
        slug,
      )
    : await rows(
        db,
        `SELECT f.*,u.full_name AS person_name FROM community_feedback f
         JOIN access_people u ON u.id=f.person WHERE f.society=$1 AND f.person=$2
         ORDER BY f.created_at DESC`,
        slug,
        actor.id,
      )
  const lost = await rows(
    db,
    `SELECT l.*,u.full_name AS person_name FROM community_lost l
     JOIN access_people u ON u.id=l.person WHERE l.society=$1 ORDER BY l.created_at DESC`,
    slug,
  )
  const polls = await rows(
    db,
    `SELECT p.*, (SELECT count(*)::int FROM community_votes v WHERE v.poll_id=p.id) AS votes
     FROM community_polls p WHERE p.society=$1 ORDER BY p.created_at DESC`,
    slug,
  )
  const myVotes = surface === 'resident'
    ? await rows(db, 'SELECT poll_id,choice FROM community_votes WHERE society=$1 AND person=$2', slug, actor.id)
    : []
  const events = await rows(
    db,
    `SELECT e.*, (SELECT count(*)::int FROM community_invites i WHERE i.event_id=e.id) AS guests
     FROM community_events e WHERE e.society=$1 ORDER BY e.starts_on DESC`,
    slug,
  )
  const invites = surface === 'resident'
    ? await rows(db, 'SELECT event_id FROM community_invites WHERE society=$1 AND person=$2', slug, actor.id)
    : await rows(
        db,
        `SELECT i.event_id,i.person,u.full_name FROM community_invites i
         JOIN access_people u ON u.id=i.person WHERE i.society=$1`,
        slug,
      )
  const posts = await rows(
    db,
    `SELECT * FROM community_posts WHERE society=$1 ${office ? '' : "AND status='Published'"}
     ORDER BY created_at DESC`,
    slug,
  )
  const visits = await rows(
    db,
    `SELECT r.id,r.title,r.status,r.due_at,r.person,p.address,u.full_name
     FROM resident_records r
     JOIN access_properties p ON p.id=r.property
     JOIN access_people u ON u.id=r.person
     WHERE r.society=$1 AND r.kind='Home visit' ${office ? '' : 'AND r.person=$2'}
     ORDER BY r.due_at DESC NULLS LAST LIMIT 120`,
    ...(office ? [slug] : [slug, actor.id]),
  )
  const bookings = await rows(
    db,
    `SELECT r.id,r.title,r.status,r.due_at,r.person,r.details,p.address,u.full_name
     FROM resident_records r
     JOIN access_properties p ON p.id=r.property
     JOIN access_people u ON u.id=r.person
     WHERE r.society=$1 AND r.kind='Booking' ${office ? '' : 'AND r.person=$2'}
     ORDER BY r.due_at DESC NULLS LAST LIMIT 120`,
    ...(office ? [slug] : [slug, actor.id]),
  )
  const facilities = await rows(
    db,
    'SELECT id,name,kind,location FROM shared_facilities WHERE society=$1 ORDER BY name',
    slug,
  )
  const properties =
    surface === 'resident'
      ? await rows(
          db,
          `SELECT p.id,p.address FROM access_properties p
           LEFT JOIN access_links l ON l.property=p.id AND l.person=$2 AND l.state IN ('active','vacated')
           WHERE p.society=$1 AND p.retired_at IS NULL AND (p.holder=$2 OR l.id IS NOT NULL)
           ORDER BY p.address`,
          slug,
          actor.id,
        )
      : await rows(
          db,
          'SELECT id,address FROM access_properties WHERE society=$1 AND retired_at IS NULL ORDER BY address',
          slug,
        )
  const people = office
    ? await rows(
        db,
        `SELECT id,full_name,kind FROM access_people
         WHERE society=$1 AND status='active' AND kind IN ('owner','family','renter')
         ORDER BY full_name`,
        slug,
      )
    : []
  return {
    version: ctx.settings.version,
    rights: ctx.rights,
    features: ctx.society.features?.[CODE] || {},
    listings,
    feedback,
    lost,
    polls,
    myVotes,
    events,
    invites,
    posts,
    visits,
    bookings,
    facilities,
    properties,
    people,
  }
}

async function mutate(ctx, b) {
  const { db, slug, actor, surface } = ctx
  const office = surface !== 'resident'

  if (b.op === 'listing') {
    deny(feature(ctx, 'listings'))
    deny(office ? ctx.rights.create : true)
    const prop = await linkedProperty(ctx, b.property)
    check(['Sale', 'Rent'].includes(b.kind), 'Choose Sale or Rent.')
    await db.query(
      `INSERT INTO community_listings(society,property,person,kind,title,body) VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        prop.id,
        surface === 'resident' ? actor.id : actor.id || prop.holder,
        b.kind,
        line(b.title, 'Title', 120),
        line(b.body, 'Details', 500),
      ],
    )
    return
  }
  if (b.op === 'closeListing') {
    const row = await one(
      db,
      'SELECT * FROM community_listings WHERE society=$1 AND id=$2 FOR UPDATE',
      [slug, key(b.id)],
    )
    check(row, 'Listing not found.', 404)
    deny(office ? ctx.rights.edit : row.person === actor.id)
    check(row.version === Number(b.itemVersion), 'Records changed. Refresh and try again.', 409)
    await db.query(`UPDATE community_listings SET status='Closed',version=version+1 WHERE id=$1`, [row.id])
    return
  }
  if (b.op === 'feedback') {
    deny(surface === 'resident')
    await db.query(`INSERT INTO community_feedback(society,person,property,title,body) VALUES($1,$2,$3,$4,$5)`, [
      slug,
      actor.id,
      b.property ? (await linkedProperty(ctx, b.property)).id : null,
      line(b.title, 'Title', 120),
      line(b.body, 'Feedback', 800),
    ])
    return
  }
  if (b.op === 'lost') {
    deny(surface === 'resident')
    check(['Lost', 'Found'].includes(b.kind), 'Choose Lost or Found.')
    await db.query(`INSERT INTO community_lost(society,person,kind,title,body) VALUES($1,$2,$3,$4,$5)`, [
      slug,
      actor.id,
      b.kind,
      line(b.title, 'Title', 120),
      line(b.body, 'Details', 500),
    ])
    return
  }
  if (b.op === 'closeLost') {
    const row = await one(
      db,
      'SELECT * FROM community_lost WHERE society=$1 AND id=$2 FOR UPDATE',
      [slug, key(b.id)],
    )
    check(row, 'Report not found.', 404)
    deny(office ? ctx.rights.edit : row.person === actor.id)
    check(['Claimed', 'Closed'].includes(b.status), 'Choose Claimed or Closed.')
    check(row.version === Number(b.itemVersion), 'Records changed. Refresh and try again.', 409)
    await db.query(`UPDATE community_lost SET status=$2,version=version+1 WHERE id=$1`, [row.id, b.status])
    return
  }
  if (b.op === 'poll') {
    deny(office && ctx.rights.create)
    const options = String(b.options || '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    check(options.length >= 2, 'Add at least two options.')
    await db.query(
      `INSERT INTO community_polls(society,title,body,options,actor) VALUES($1,$2,$3,$4,$5)`,
      [
        slug,
        line(b.title, 'Question', 160),
        b.body ? line(b.body, 'Details', 400) : '',
        JSON.stringify(options),
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'closePoll') {
    deny(office && ctx.rights.edit)
    const row = await one(
      db,
      'SELECT * FROM community_polls WHERE society=$1 AND id=$2 FOR UPDATE',
      [slug, key(b.id)],
    )
    check(row, 'Poll not found.', 404)
    check(row.version === Number(b.itemVersion), 'Records changed. Refresh and try again.', 409)
    await db.query(`UPDATE community_polls SET status='Closed',version=version+1 WHERE id=$1`, [row.id])
    return
  }
  if (b.op === 'vote') {
    deny(surface === 'resident')
    const poll = await one(
      db,
      "SELECT * FROM community_polls WHERE society=$1 AND id=$2 AND status='Open' FOR UPDATE",
      [slug, key(b.id)],
    )
    check(poll, 'Poll is closed.', 409)
    const options = Array.isArray(poll.options) ? poll.options : []
    check(options.includes(b.choice), 'Choose one of the listed options.')
    await db.query(
      `INSERT INTO community_votes(poll_id,society,person,choice) VALUES($1,$2,$3,$4)
       ON CONFLICT (poll_id, person) DO UPDATE SET choice=EXCLUDED.choice`,
      [poll.id, slug, actor.id, b.choice],
    )
    return
  }
  if (b.op === 'event') {
    deny(feature(ctx, 'events'))
    deny(office && ctx.rights.create)
    await db.query(
      `INSERT INTO community_events(society,title,body,venue,starts_on,actor) VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        line(b.title, 'Title', 120),
        line(b.body, 'Details', 500),
        b.venue ? line(b.venue, 'Venue', 120) : '',
        dateOnly(b.startsOn),
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'invite') {
    deny(feature(ctx, 'events'))
    deny(office && ctx.rights.edit)
    const event = await one(
      db,
      "SELECT * FROM community_events WHERE society=$1 AND id=$2 AND status='Open'",
      [slug, key(b.id)],
    )
    check(event, 'Event not found.', 404)
    const person = await one(
      db,
      `SELECT id FROM access_people WHERE society=$1 AND id=$2 AND status='active'
       AND kind IN ('owner','family','renter')`,
      [slug, key(b.person)],
    )
    check(person, 'Resident not found.', 404)
    await db.query(
      `INSERT INTO community_invites(event_id,society,person) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,
      [event.id, slug, person.id],
    )
    return
  }
  if (b.op === 'rsvp') {
    deny(feature(ctx, 'events'))
    deny(surface === 'resident')
    const event = await one(
      db,
      "SELECT * FROM community_events WHERE society=$1 AND id=$2 AND status='Open'",
      [slug, key(b.id)],
    )
    check(event, 'Event not available.', 409)
    await db.query(
      `INSERT INTO community_invites(event_id,society,person) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,
      [event.id, slug, actor.id],
    )
    return
  }
  if (b.op === 'cancelEvent') {
    deny(office && ctx.rights.edit)
    const row = await one(
      db,
      'SELECT * FROM community_events WHERE society=$1 AND id=$2 FOR UPDATE',
      [slug, key(b.id)],
    )
    check(row, 'Event not found.', 404)
    check(row.version === Number(b.itemVersion), 'Records changed. Refresh and try again.', 409)
    await db.query(`UPDATE community_events SET status='Cancelled',version=version+1 WHERE id=$1`, [row.id])
    return
  }
  if (b.op === 'post') {
    deny(office && ctx.rights.create)
    const title = line(b.title, 'Title', 120)
    const body = line(b.body, 'Notice', 800)
    await db.query(`INSERT INTO community_posts(society,title,body,actor) VALUES($1,$2,$3,$4)`, [
      slug,
      title,
      body,
      actor.login,
    ])
    await deliver(db, slug, {
      residents: true,
      title,
      body,
      href: '#community',
      source: '39',
    })
    return
  }
  if (b.op === 'withdrawPost') {
    deny(office && ctx.rights.edit)
    const row = await one(
      db,
      'SELECT * FROM community_posts WHERE society=$1 AND id=$2 FOR UPDATE',
      [slug, key(b.id)],
    )
    check(row, 'Notice not found.', 404)
    check(row.version === Number(b.itemVersion), 'Records changed. Refresh and try again.', 409)
    await db.query(`UPDATE community_posts SET status='Withdrawn',version=version+1 WHERE id=$1`, [row.id])
    return
  }
  if (b.op === 'home') {
    deny(office ? ctx.rights.create : true)
    const prop = await linkedProperty(ctx, b.property)
    check(typeof b.date === 'string' && Date.parse(b.date) > Date.now(), 'Choose a future time.')
    await db.query(
      `INSERT INTO resident_records(society,property,person,kind,title,due_at)
       VALUES($1,$2,$3,'Home visit',$4,$5)`,
      [slug, prop.id, surface === 'resident' ? actor.id : actor.id || prop.holder, line(b.title, 'Service', 150), b.date],
    )
    return
  }
  if (b.op === 'reserve') {
    deny(feature(ctx, 'reservations'))
    deny(office ? ctx.rights.create : true)
    const prop = await linkedProperty(ctx, b.property)
    check(typeof b.date === 'string' && Date.parse(b.date) > Date.now(), 'Choose a future time.')
    const facility = await one(
      db,
      'SELECT id,name FROM shared_facilities WHERE society=$1 AND id=$2',
      [slug, key(b.facilityId)],
    )
    check(facility, 'Facility not found.', 404)
    await db.query(
      `INSERT INTO resident_records(society,property,person,kind,title,due_at,details)
       VALUES($1,$2,$3,'Booking',$4,$5,$6)`,
      [
        slug,
        prop.id,
        surface === 'resident' ? actor.id : actor.id || prop.holder,
        line(b.title || facility.name, 'Booking', 150),
        b.date,
        { facility_id: facility.id, facility_name: facility.name },
      ],
    )
    return
  }
  if (b.op === 'withdraw') {
    const r = await one(
      db,
      `SELECT * FROM resident_records WHERE society=$1 AND id=$2 AND person=$3
       AND kind IN ('Home visit','Booking') AND status='Open' FOR UPDATE`,
      [slug, key(b.id), actor.id],
    )
    deny(r)
    await db.query(
      `UPDATE resident_records SET status='Cancelled',refund_due=CASE WHEN kind='Booking' AND paid>0
       THEN round(paid*refund_percent::numeric/100) ELSE NULL END WHERE id=$1`,
      [r.id],
    )
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function communityHub(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff', 'resident'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const ctx = await context(db, slug, surface, token, !!b)
    if (surface === 'resident') deny(ctx.society.modules[CODE] === 'Enabled')
    else {
      guardModule(ctx, CODE)
      ctx.rights = rights(ctx, CODE)
    }
    ctx.rights = ctx.rights || {
      view: true,
      create: true,
      edit: true,
      delete: false,
    }
    if (!b) return workspace(ctx)
    check(ctx.settings.version === b.version, 'Records changed. Refresh and try again.', 409)
    await mutate(ctx, b)
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    await db.query('UPDATE societies SET revision=revision+1 WHERE slug=$1', [slug])
    return workspace(ctx)
  })
}

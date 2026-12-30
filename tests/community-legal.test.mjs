import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { localDb } from '../scripts/local-db.mjs'
import { install } from '../lib/install.mjs'
import { signIn, one } from '../lib/data.mjs'
import { mutate } from '../lib/societies.mjs'
import { inspect, command } from '../lib/access/service.mjs'
import { openSession } from '../lib/access/core.mjs'
import { legal } from '../lib/legal/service.mjs'
import { inbox } from '../lib/notify/service.mjs'
import { communityHub } from '../lib/community/hub.mjs'

const denied = (fn) => assert.rejects(fn, (e) => e.status === 403)

test('Modules 37–39 · legal archive, notifications and community services (D280–D282)', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  await install(db, credentials.password)
  const root = await signIn(db, credentials)
  const slug = 'foechs'
  const act = (fn, surface = 'office', token = root) => async (body) => {
    const v = await fn(db, slug, surface, token, {})
    return fn(db, slug, surface, token, {}, { version: v.version, ...body })
  }

  const office = await inspect(db, slug, 'office', root)
  const owner = office.members.find((p) => p.login === '1025')
  const cred = await command(db, slug, 'office', root, {
    op: 'reset',
    id: owner.id,
    identity: true,
    version: office.version,
  })
  const resident = await openSession(db, slug, 'resident', {
    username: cred.login,
    password: cred.secret,
  })
  const home = office.properties.find((p) => p.address.endsWith('House 86')) || office.properties[0]
  const later = new Date(Date.now() + 3 * 86400000).toISOString()

  await t.test('37 · case, dated update, document link, archive', async () => {
    const run = act(legal)
    await run({ op: 'case', subject: 'Test easement claim', notes: 'Opened for test.' })
    let v = await legal(db, slug, 'office', root, {})
    const row = v.cases.find((c) => c.subject === 'Test easement claim')
    assert.ok(row)
    assert.match(row.reference, /^LEG-/)
    v = await run({ op: 'note', id: row.id, caseVersion: row.version, body: 'Hearing listed next month.' })
    assert.ok(v.updates.some((u) => u.case_id === row.id && u.body.includes('Hearing')))
    const pdf = Buffer.from('%PDF-1.4 test').toString('base64')
    v = await run({
      op: 'document',
      caseId: row.id,
      title: 'Written statement',
      file: { label: 'ws.pdf', name: 'ws.pdf', mime: 'application/pdf', data: pdf },
    })
    const doc = v.documents.find((d) => d.case_id === row.id)
    assert.equal(doc.title, 'Written statement')
    const file = await legal(db, slug, 'office', root, { attachment: doc.id })
    assert.equal(file.mime, 'application/pdf')
    const fresh = v.cases.find((c) => c.id === row.id)
    v = await run({ op: 'status', id: row.id, status: 'Archived', caseVersion: fresh.version })
    assert.equal(v.cases.find((c) => c.id === row.id).status, 'Archived')
    await assert.rejects(
      () =>
        run({
          op: 'note',
          id: row.id,
          caseVersion: fresh.version,
          body: 'Stale',
        }),
      (e) => e.status === 409,
    )
  })

  await t.test('38 · in-app inbox stores notices and respects access on open', async () => {
    const send = act(inbox)
    await send({
      op: 'send',
      title: 'Office briefing',
      body: 'Stored even without push permission.',
      audience: 'office',
    })
    let v = await inbox(db, slug, 'office', root, {})
    const note = v.items.find((n) => n.title === 'Office briefing')
    assert.ok(note)
    assert.equal(note.unread, true)
    v = await send({ op: 'read', id: note.id })
    assert.equal(v.items.find((n) => n.id === note.id).unread, false)
    await send({
      op: 'send',
      title: 'Resident news',
      body: 'Portal notice.',
      audience: 'residents',
    })
    const mine = await inbox(db, slug, 'resident', resident, {})
    assert.ok(mine.items.some((n) => n.title === 'Resident news'))
    const opened = await act(inbox, 'resident', resident)({
      op: 'read',
      id: mine.items.find((n) => n.title === 'Resident news').id,
    })
    assert.equal(opened.href, '#community')
  })

  await t.test('39 · eight services, listings do not transfer, invites are not passes', async () => {
    const res = act(communityHub, 'resident', resident)
    const off = act(communityHub)
    const holder = await one(db, 'SELECT holder FROM access_properties WHERE id=$1', [home.id])
    await res({
      op: 'listing',
      property: home.id,
      kind: 'Sale',
      title: 'House listed for test',
      body: 'Does not transfer title.',
    })
    const after = await one(db, 'SELECT holder FROM access_properties WHERE id=$1', [home.id])
    assert.equal(after.holder, holder.holder)
    await res({ op: 'feedback', title: 'Park benches', body: 'Need more shade, not a repair ticket.' })
    await res({ op: 'lost', kind: 'Lost', title: 'Blue umbrella', body: 'Near the mosque.' })
    await off({
      op: 'poll',
      title: 'Test lighting hours',
      options: 'Dusk to 21:00\nDusk to 22:00',
    })
    let hub = await communityHub(db, slug, 'resident', resident, {})
    const poll = hub.polls.find((p) => p.title === 'Test lighting hours')
    await res({ op: 'vote', id: poll.id, choice: 'Dusk to 21:00' })
    hub = await communityHub(db, slug, 'resident', resident, {})
    assert.equal(hub.myVotes.find((x) => x.poll_id === poll.id).choice, 'Dusk to 21:00')
    await res({ op: 'home', property: home.id, title: 'Electrician', date: later })
    hub = await communityHub(db, slug, 'office', root, {})
    const facility = hub.facilities[0]
    assert.ok(facility)
    await res({
      op: 'reserve',
      property: home.id,
      facilityId: facility.id,
      title: 'Birthday lawn',
      date: later,
    })
    await off({
      op: 'event',
      title: 'Test sports day',
      body: 'Bring water.',
      venue: 'Park',
      startsOn: '2027-04-01',
    })
    hub = await communityHub(db, slug, 'office', root, {})
    const event = hub.events.find((e) => e.title === 'Test sports day')
    await off({ op: 'invite', id: event.id, person: owner.id })
    const pass = await one(
      db,
      `SELECT 1 FROM resident_records WHERE society=$1 AND person=$2 AND kind IN ('Invitation','Gate pass')
       AND title LIKE '%sports%'`,
      [slug, owner.id],
    )
    assert.equal(pass, null)
    const invite = await one(
      db,
      'SELECT 1 FROM community_invites WHERE event_id=$1 AND person=$2',
      [event.id, owner.id],
    )
    assert.ok(invite)
    await off({
      op: 'post',
      title: 'Tankers on Tuesday',
      body: 'Block C refill window.',
    })
    const news = await inbox(db, slug, 'resident', resident, {})
    assert.ok(news.items.some((n) => n.title === 'Tankers on Tuesday'))
    hub = await communityHub(db, slug, 'resident', resident, {})
    assert.ok(hub.listings.some((l) => l.title === 'House listed for test'))
    assert.ok(hub.visits.some((r) => r.title === 'Electrician'))
    assert.ok(hub.bookings.some((r) => r.title === 'Birthday lawn'))
  })

  await t.test('permission, module off, isolation and stale writes', async () => {
    const accounts = await inspect(db, slug, 'office', root)
    const emp = accounts.employees.find((p) => p.login === 'EMP-002')
    const cred = await command(db, slug, 'office', root, {
      op: 'reset',
      id: emp.id,
      version: accounts.version,
    })
    const staff = await openSession(db, slug, 'staff', { username: cred.login, password: cred.secret })
    await denied(() => legal(db, slug, 'staff', staff, {}))
    await denied(() => communityHub(db, slug, 'staff', staff, {}))
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{37}','\"Disabled\"') WHERE slug=$1", [
      slug,
    ])
    await denied(() => legal(db, slug, 'office', root, {}))
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{37}','\"Enabled\"') WHERE slug=$1", [
      slug,
    ])
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{39}','\"Disabled\"') WHERE slug=$1", [
      slug,
    ])
    await denied(() => communityHub(db, slug, 'resident', resident, {}))
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{39}','\"Enabled\"') WHERE slug=$1", [
      slug,
    ])
    await mutate(db, root, 'societies', {
      slug: 'east-hub',
      profile: { name: 'East Hub', city: 'Lahore', address: 'Office' },
      username: 'EastHubOffice',
      password: randomBytes(20).toString('base64url'),
    })
    const east = await legal(db, 'east-hub', 'office', root, {})
    assert.equal(
      east.cases.some((c) => c.subject === 'Test easement claim'),
      false,
    )
    await assert.rejects(
      () => legal(db, slug, 'office', root, {}, { op: 'case', version: 0, subject: 'Stale case' }),
      (e) => e.status === 409,
    )
  })
})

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
import { reports } from '../lib/reports/service.mjs'

const denied = (fn) => assert.rejects(fn, (e) => e.status === 403)

test('Module 40 · reports, imports, backups and audit (D283)', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  await install(db, credentials.password)
  const root = await signIn(db, credentials)
  const slug = 'foechs'
  const act = (fn, surface = 'office', token = root) => async (body) => {
    const v = await fn(db, slug, surface, token, {})
    return fn(db, slug, surface, token, {}, { version: v.version, ...body })
  }

  await t.test('run filtered report and export needs 40:Export', async () => {
    const run = await act(reports)({ op: 'run', report: 'properties', q: 'House 86' })
    assert.ok(run.headers.includes('Address'))
    assert.ok(run.rows.some((r) => String(r[0]).includes('House 86')))
    assert.equal(
      run.rows.some((r) => !String(r[0]).toLowerCase().includes('house 86') && run.filters.q === 'House 86'),
      false,
    )
    const pdf = await act(reports)({ op: 'export', report: 'properties', format: 'pdf', q: 'House 86' })
    assert.equal(pdf.format, 'pdf')
    assert.match(Buffer.from(pdf.data, 'base64').subarray(0, 5).toString(), /%PDF/)
    const xls = await act(reports)({ op: 'export', report: 'accounts', format: 'excel' })
    assert.equal(xls.format, 'excel')
    assert.ok(xls.rows.some((r) => r[0] === '1025'))
    const accounts = await inspect(db, slug, 'office', root)
    const emp = accounts.employees.find((p) => p.login === 'EMP-002')
    await db.query(
      `UPDATE access_people SET overrides = overrides || '{"40:View": true}'::jsonb WHERE id=$1`,
      [emp.id],
    )
    const cred = await command(db, slug, 'office', root, {
      op: 'reset',
      id: emp.id,
      version: (await inspect(db, slug, 'office', root)).version,
    })
    const staff = await openSession(db, slug, 'staff', { username: cred.login, password: cred.secret })
    const view = await reports(db, slug, 'staff', staff, {})
    assert.ok(view.catalog.some((r) => r.id === 'tickets'))
    assert.equal(view.catalog.some((r) => r.id === 'properties'), false)
    await denied(() =>
      reports(db, slug, 'staff', staff, {}, { op: 'export', version: view.version, report: 'tickets', format: 'excel' }),
    )
  })

  await t.test('property and identity imports apply D235 and D238 in this society', async () => {
    const run = act(reports)
    const existing = await run({
      op: 'preview',
      kind: 'Property',
      rows: [{ address: 'Block A · Street 3 · House 86', holder: '1025' }],
    })
    assert.equal(existing.rows[0].status, 'Duplicate')
    const fresh = await run({
      op: 'commit',
      kind: 'Property',
      rows: [{ address: 'Block E · Street 1 · House 9', holder: '1025' }],
    })
    assert.equal(fresh.rows[0].status, 'Ready')
    const stored = await one(
      db,
      `SELECT 1 FROM access_properties WHERE society=$1 AND lower(address)=lower($2)`,
      [slug, 'Block E · Street 1 · House 9'],
    )
    assert.ok(stored)
    const again = await run({
      op: 'preview',
      kind: 'Property',
      rows: [{ address: 'Block E · Street 1 · House 9', holder: '1025' }],
    })
    assert.equal(again.rows[0].status, 'Duplicate')
    const ident = await run({
      op: 'preview',
      kind: 'Identity',
      rows: [{ name: 'Olive Square Trading', idType: 'Registration', identity: 'DEMOFO07001' }],
    })
    assert.equal(ident.rows[0].status, 'Duplicate')
    const unique = await run({
      op: 'preview',
      kind: 'Identity',
      rows: [{ name: 'New Applicant', idType: 'Passport', identity: 'ZZ99999' }],
    })
    assert.equal(unique.rows[0].status, 'Ready')
    const members = await one(db, `SELECT count(*)::int AS c FROM memberships WHERE society=$1 AND identity='ZZ99999'`, [
      slug,
    ])
    assert.equal(members.c, 0)
  })

  await t.test('backup restore stays in society and does not notify', async () => {
    const pdf = Buffer.from('%PDF-1.4 restore-test').toString('base64')
    const fileLegal = act(legal)
    await fileLegal({
      op: 'case',
      subject: 'Restore drill case',
      notes: 'Snapshot this file.',
    })
    let cases = await legal(db, slug, 'office', root, {})
    const row = cases.cases.find((c) => c.subject === 'Restore drill case')
    await fileLegal({
      op: 'document',
      caseId: row.id,
      title: 'Pleading',
      file: { label: 'plead.pdf', name: 'plead.pdf', mime: 'application/pdf', data: pdf },
    })
    const inboxBefore = await one(db, 'SELECT count(*)::int AS c FROM inbox_notifications WHERE society=$1', [slug])
    await act(reports)({ op: 'backup' })
    const pack = await reports(db, slug, 'office', root, {})
    const snap = pack.backups.find((b) => b.kind === 'Manual')
    assert.equal(snap.payload_society, slug)
    await act(reports)({ op: 'restore', id: snap.id })
    const restored = await one(db, 'SELECT 1 FROM legal_cases WHERE society=$1 AND reference=$2', [
      slug,
      row.reference + '-R',
    ])
    assert.ok(restored)
    const copy = await one(
      db,
      `SELECT 1 FROM legal_documents WHERE society=$1 AND title LIKE '%(restored)%' AND name='plead.pdf'`,
      [slug],
    )
    assert.ok(copy)
    const inboxAfter = await one(db, 'SELECT count(*)::int AS c FROM inbox_notifications WHERE society=$1', [slug])
    assert.equal(inboxAfter.c, inboxBefore.c)
  })

  await t.test('module off, isolation and stale writes', async () => {
    const accounts = await inspect(db, slug, 'office', root)
    const emp = accounts.employees.find((p) => p.login === 'EMP-002')
    const cred = await command(db, slug, 'office', root, {
      op: 'reset',
      id: emp.id,
      version: accounts.version,
    })
    const staff = await openSession(db, slug, 'staff', { username: cred.login, password: cred.secret })
    await db.query(`UPDATE access_people SET overrides='{}'::jsonb WHERE id=$1`, [emp.id])
    await denied(() => reports(db, slug, 'staff', staff, {}))
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{40}','\"Disabled\"') WHERE slug=$1", [slug])
    await denied(() => reports(db, slug, 'office', root, {}))
    await db.query("UPDATE societies SET modules=jsonb_set(modules,'{40}','\"Enabled\"') WHERE slug=$1", [slug])
    await mutate(db, root, 'societies', {
      slug: 'west-hub',
      profile: { name: 'West Hub', city: 'Karachi', address: 'Office' },
      username: 'WestHubOffice',
      password: randomBytes(20).toString('base64url'),
    })
    const west = await reports(db, 'west-hub', 'office', root, {})
    const run = await reports(db, 'west-hub', 'office', root, {}, {
      version: west.version,
      op: 'run',
      report: 'properties',
    })
    assert.equal(run.rows.some((r) => String(r[0]).includes('House 86')), false)
    await assert.rejects(
      () => reports(db, slug, 'office', root, {}, { op: 'run', version: 0, report: 'accounts' }),
      (e) => e.status === 409,
    )
    const s = await reports(db, slug, 'office', root, {})
    await assert.rejects(
      () =>
        reports(db, slug, 'office', root, {}, {
          op: 'settings',
          version: s.version,
          settingsVersion: 0,
          frequency: 'Manual',
          retainDays: 14,
        }),
      (e) => e.status === 409,
    )
  })
})

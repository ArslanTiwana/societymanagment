import { seedCommunity } from './community/seed.mjs'
import { seedOperations } from './operations/seed.mjs'
import { seedHr } from './hr/seed.mjs'
import { seedOps33 } from './procurement/seed.mjs'
import { seedLegalCommunity } from './legal/seed.mjs'
import { seed as seedpossession } from './possession/seed.mjs'
import { seed as seedtransfers } from './transfers/seed.mjs'
import { seed as seedcertificates } from './certificates/seed.mjs'
import { seedBookings } from './bookings/seed.mjs'
import { seedMembership } from './membership/seed.mjs'
import { seedRegistry } from './registry/seed.mjs'
import { seedLand } from './land/seed.mjs'
import { seedDashboard } from './dashboard/seed.mjs'
import { bootstrap } from './org/bootstrap.mjs'
import { seedAccounts } from './access/seed.mjs'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { one, transaction, appoint } from './data.mjs'
import { createSociety, submitWork } from './societies.mjs'
import { defaults } from './catalog.mjs'

export async function install(pool, initial) {
  const sql = await readFile(new URL('../db/001-platform.sql', import.meta.url), 'utf8')
  return transaction(pool.migrationPool || pool, async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(420001)')
    await db.query(sql)
    await db.query(await readFile(new URL('../db/002-access.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/003-organization.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/004-dashboard.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/005-land.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/006-registry.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/007-membership.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/008-bookings.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/009-cases.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/012-community.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/013-billing.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/014-accounting.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/015-operations.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/016-hr.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/017-hr-self.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/018-hr-attendance-time.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/019-ops-33-35.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/020-legal-notify-community.sql', import.meta.url), 'utf8'))
    await db.query(await readFile(new URL('../db/021-reports.sql', import.meta.url), 'utf8'))
    await db.query('INSERT INTO access_settings(society) SELECT slug FROM societies ON CONFLICT DO NOTHING')
    if (await one(db, 'SELECT 1 FROM societies WHERE slug=$1', ['foechs'])) {
      await seedOperations(db)
      await seedHr(db)
      await seedOps33(db)
      await seedLegalCommunity(db)
    }
    if (await one(db, 'SELECT id FROM administrators WHERE society IS NULL')) {
      await seedAccounts(db)
      await bootstrap(db)
      await seedDashboard(db)
      await seedLand(db)
      await seedRegistry(db)
      await seedMembership(db)
      await seedBookings(db)
      await seedpossession(db)
      await seedtransfers(db)
      await seedcertificates(db)
      await seedCommunity(db)
      await seedOperations(db)
      await seedHr(db)
      await seedOps33(db)
      await seedLegalCommunity(db)
      return false
    }
    const admin = await appoint(db, null, 'Admin', initial)
    const rules = {
      ...defaults,
      calendar: { ...defaults.calendar, holidays: ['2026-12-25', '2027-02-05', '2027-03-23'] },
      charges: [
        { kind: 'Fee', name: 'Possession application', amount: 15000, days: 15 },
        { kind: 'Charge', name: 'Application processing', amount: 1500, days: 10 },
        { kind: 'Fine', name: 'Late submission', amount: 500, days: 7 },
      ],
      applications: {
        requirements: ['Membership verified', 'Dues cleared'],
        documents: ['CNIC copy', 'Allotment letter'],
      },
      approvals: [
        { role: 'Department head', limit: 50000 },
        { role: 'Society Super Admin', limit: 500000 },
      ],
      complaints: { hours: 48, escalate: 6, officer: 'General Administration' },
      properties: { ...defaults.properties, levels: ['Sector', 'Block', 'Street', 'Property'] },
    }
    const society = await createSociety(
      db,
      admin,
      {
        slug: 'foechs',
        profile: { name: 'FOECHS', city: 'Islamabad', address: 'Main scheme, central office' },
        username: 'OfficeAdmin',
        password: randomBytes(32).toString('base64url'),
      },
      rules,
      true,
    )
    for (const [module, title] of [
      ['09', 'Possession request · Block B, Plot 127'],
      ['09', 'Demarcation · Block A, Plot 54'],
      ['11', 'NDC request · Block C, Plot 205'],
      ['26', 'Streetlight repair · Block D, Street 2'],
      ['26', 'Water supply · Block C, Street 8'],
      ['15', 'Vehicle access · Block A, House 86'],
    ])
      await submitWork(db, society, module, title)
    await seedAccounts(db)
    await bootstrap(db)
    await seedDashboard(db)
    await seedLand(db)
    await seedRegistry(db)
    await seedMembership(db)
    await seedBookings(db)
    await seedpossession(db)
    await seedtransfers(db)
    await seedcertificates(db)
    await seedCommunity(db)
    await seedOperations(db)
    await seedHr(db)
    await seedOps33(db)
    await seedLegalCommunity(db)
    return true
  })
}

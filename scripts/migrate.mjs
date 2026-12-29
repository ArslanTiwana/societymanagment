import pg from 'pg'
import { connection } from '../lib/data.mjs'
import { install } from '../lib/install.mjs'

if (process.argv.includes('--vercel') && process.env.VERCEL_ENV !== 'production') {
  console.log('Database setup skipped outside the production target.')
} else {
  const pool = new pg.Pool({ connectionString: connection(true), max: 1, connectionTimeoutMillis: 15000 })
  try {
    const first = await install(pool, process.env.PLATFORM_INITIAL_PASSWORD)
    console.log(first ? 'Platform and FOECHS initialized.' : 'Platform schema verified.')
  } catch (error) {
    console.error('Database setup failed.', error.code || error.name)
    process.exitCode = 1
  } finally {
    await pool.end()
  }
}

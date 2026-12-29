import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import pg from 'pg'
import { prismaDatabase } from '../lib/prisma.mjs'
import { randomBytes } from 'node:crypto'
import { install } from '../lib/install.mjs'

export async function localDb() {
  const engine = await PGlite.create()
  const server = new PGLiteSocketServer({ db: engine, host: '127.0.0.1', port: 0, maxConnections: 10 })
  await server.start()
  const url = 'postgres://postgres@' + server.getServerConn() + '/postgres'
  const db = prismaDatabase(new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 10000 }))
  const credentials = { username: 'Admin', password: randomBytes(18).toString('base64url') }
  const close = async () => {
    await db.end()
    await server.stop()
    await engine.close()
  }
  try {
    await install(db, credentials.password)
  } catch (err) {
    await close()
    throw err
  }
  return { db, url, credentials, close }
}

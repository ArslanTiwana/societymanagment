import { PrismaClient, Prisma } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

// Preserve the original JSON API for int8, numeric and bytea fields.
function value(v) {
  if (typeof v === 'bigint' || Prisma.Decimal.isDecimal(v)) return v.toString()
  if (v instanceof Uint8Array) return Buffer.from(v)
  return v
}
function bind(v) {
  if (v === undefined) return null
  if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof Uint8Array))
    return JSON.stringify(v)
  return v
}

// Compatibility for the existing numbered PostgreSQL statements. SQL comes only from
// application source. All external values remain separate driver parameters.
function scoped(prisma) {
  return {
    prisma,
    async query(sql, parameters = []) {
      const args = parameters.map(bind)
      const returns = /^\s*(SELECT|WITH)\b|\bRETURNING\b/i.test(sql)
      if (!returns) return { rows: [], rowCount: await prisma.$executeRawUnsafe(sql, ...args) }
      const rows = await prisma.$queryRawUnsafe(sql, ...args)
      for (const row of rows) for (const key of Object.keys(row)) row[key] = value(row[key])
      return { rows, rowCount: rows.length }
    },
  }
}

export function prismaDatabase(pool) {
  const adapter = new PrismaPg(pool)
  const client = new PrismaClient({
    adapter,
    transactionOptions: { maxWait: 15000, timeout: 30000 },
    errorFormat: 'minimal',
  })
  return {
    ...scoped(client),
    migrationPool: pool,
    transaction: (work) => client.$transaction((tx) => work(scoped(tx))),
    async end() {
      await client.$disconnect()
      await pool.end()
    },
  }
}

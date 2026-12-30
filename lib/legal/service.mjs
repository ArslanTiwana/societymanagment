import { randomUUID } from 'node:crypto'
import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { rights, guardModule, attachLine } from '../operations/shared.mjs'

const CODE = '37'
const STATUSES = ['Open', 'On hold', 'Closed', 'Archived']

async function nextRef(db, slug) {
  const year = new Date().getFullYear()
  const n = await one(
    db,
    `SELECT count(*)::int AS c FROM legal_cases WHERE society=$1 AND reference LIKE $2`,
    [slug, 'LEG-' + year + '-%'],
  )
  return `LEG-${year}-${String((n?.c || 0) + 1).padStart(4, '0')}`
}

async function workspace(ctx) {
  const { db, slug } = ctx
  const cases = await rows(
    db,
    `SELECT id,reference,subject,status,notes,version,actor,created_at,updated_at
     FROM legal_cases WHERE society=$1 ORDER BY created_at DESC`,
    slug,
  )
  const updates = await rows(
    db,
    `SELECT u.id,u.case_id,u.body,u.actor,u.occurred_at
     FROM legal_updates u JOIN legal_cases c ON c.id=u.case_id
     WHERE u.society=$1 ORDER BY u.id DESC LIMIT 400`,
    slug,
  )
  const documents = await rows(
    db,
    `SELECT id,case_id,title,name,mime,actor,created_at FROM legal_documents
     WHERE society=$1 ORDER BY created_at DESC`,
    slug,
  )
  return { version: ctx.settings.version, rights: ctx.rights, cases, updates, documents }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  if (b.op === 'case') {
    deny(ctx.rights.create)
    const reference = b.reference ? line(b.reference, 'Reference', 40) : await nextRef(db, slug)
    await db.query(
      `INSERT INTO legal_cases(society,reference,subject,notes,actor) VALUES($1,$2,$3,$4,$5)`,
      [slug, reference, line(b.subject, 'Subject', 160), b.notes ? line(b.notes, 'Notes', 500) : '', actor.login],
    )
    return
  }
  if (b.op === 'note') {
    deny(ctx.rights.edit)
    const row = await one(
      db,
      'SELECT * FROM legal_cases WHERE society=$1 AND id=$2 FOR UPDATE',
      [slug, key(b.id)],
    )
    check(row, 'Case not found.', 404)
    check(row.version === Number(b.caseVersion), 'Records changed. Refresh and try again.', 409)
    await db.query(`INSERT INTO legal_updates(society,case_id,body,actor) VALUES($1,$2,$3,$4)`, [
      slug,
      row.id,
      line(b.body, 'Update', 500),
      actor.login,
    ])
    await db.query(
      `UPDATE legal_cases SET version=version+1,updated_at=now() WHERE id=$1`,
      [row.id],
    )
    return
  }
  if (b.op === 'status') {
    deny(ctx.rights.edit)
    check(STATUSES.includes(b.status), 'Choose a valid case status.')
    const row = await one(
      db,
      'SELECT * FROM legal_cases WHERE society=$1 AND id=$2 FOR UPDATE',
      [slug, key(b.id)],
    )
    check(row, 'Case not found.', 404)
    check(row.version === Number(b.caseVersion), 'Records changed. Refresh and try again.', 409)
    await db.query(
      `UPDATE legal_cases SET status=$2,version=version+1,updated_at=now() WHERE id=$1`,
      [row.id, b.status],
    )
    await db.query(`INSERT INTO legal_updates(society,case_id,body,actor) VALUES($1,$2,$3,$4)`, [
      slug,
      row.id,
      'Status set to ' + b.status,
      actor.login,
    ])
    return
  }
  if (b.op === 'document') {
    deny(ctx.rights.create)
    const file = attachLine(b.file || b.attachment)
    let caseId = null
    if (b.caseId) {
      const row = await one(db, 'SELECT id FROM legal_cases WHERE society=$1 AND id=$2', [
        slug,
        key(b.caseId),
      ])
      check(row, 'Case not found.', 404)
      caseId = row.id
    }
    await db.query(
      `INSERT INTO legal_documents(id,society,case_id,title,name,mime,content,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        randomUUID(),
        slug,
        caseId,
        line(b.title || file.label, 'Title', 120),
        file.name,
        file.mime,
        file.content,
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'removeDoc') {
    deny(ctx.rights.delete)
    const n = await db.query('DELETE FROM legal_documents WHERE society=$1 AND id=$2', [slug, key(b.id)])
    check(n.rowCount, 'Document not found.', 404)
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function legal(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const ctx = await context(db, slug, surface, token, !!b)
    guardModule(ctx, CODE)
    ctx.rights = rights(ctx, CODE)
    if (q?.attachment) {
      const file = await one(
        db,
        'SELECT name,mime,content FROM legal_documents WHERE society=$1 AND id=$2',
        [slug, key(q.attachment)],
      )
      check(file, 'Document not found.', 404)
      return file
    }
    if (!b) return workspace(ctx)
    check(ctx.settings.version === b.version, 'Records changed. Refresh and try again.', 409)
    await mutate(ctx, b)
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    await db.query('UPDATE societies SET revision=revision+1 WHERE slug=$1', [slug])
    return workspace(ctx)
  })
}

import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows, number, dateOnly } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { rights, guardModule } from '../operations/shared.mjs'

const CODE = '34'

function whole(v, min, max) {
  if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) v = Number(v.trim())
  return number(v, min, max)
}

async function projectOf(db, slug, id) {
  const row = await one(db, 'SELECT * FROM projects WHERE society=$1 AND id=$2 FOR UPDATE', [slug, key(id)])
  check(row, 'Project not found.', 404)
  return row
}

async function workspace(ctx) {
  const { db, slug } = ctx
  const projects = await rows(db, 'SELECT * FROM projects WHERE society=$1 ORDER BY created_at DESC', slug)
  const contractors = await rows(
    db,
    `SELECT c.*,p.name AS project_name FROM project_contractors c
     JOIN projects p ON p.id=c.project_id WHERE c.society=$1 ORDER BY c.name`,
    slug,
  )
  const boq = await rows(
    db,
    `SELECT b.*,p.name AS project_name FROM project_boq b
     JOIN projects p ON p.id=b.project_id WHERE b.society=$1 ORDER BY b.description`,
    slug,
  )
  const milestones = await rows(
    db,
    `SELECT m.*,p.name AS project_name FROM project_milestones m
     JOIN projects p ON p.id=m.project_id WHERE m.society=$1 ORDER BY m.due_on NULLS LAST`,
    slug,
  )
  const photos = await rows(
    db,
    `SELECT r.*,p.name AS project_name FROM project_photos r
     JOIN projects p ON p.id=r.project_id WHERE r.society=$1 ORDER BY r.created_at DESC LIMIT 80`,
    slug,
  )
  const inspections = await rows(
    db,
    `SELECT i.*,p.name AS project_name FROM project_inspections i
     JOIN projects p ON p.id=i.project_id WHERE i.society=$1 ORDER BY i.inspected_on DESC LIMIT 80`,
    slug,
  )
  const measures = await rows(
    db,
    `SELECT m.*,p.name AS project_name FROM project_measures m
     JOIN projects p ON p.id=m.project_id WHERE m.society=$1 ORDER BY m.recorded_on DESC LIMIT 80`,
    slug,
  )
  const bills = await rows(
    db,
    `SELECT b.*,p.name AS project_name,c.name AS contractor_name
     FROM project_bills b
     JOIN projects p ON p.id=b.project_id
     LEFT JOIN project_contractors c ON c.id=b.contractor_id
     WHERE b.society=$1 ORDER BY b.billed_on DESC LIMIT 80`,
    slug,
  )
  const certificates = await rows(
    db,
    `SELECT x.*,p.name AS project_name FROM project_certificates x
     JOIN projects p ON p.id=x.project_id WHERE x.society=$1 ORDER BY x.issued_on DESC`,
    slug,
  )
  return {
    version: ctx.settings.version,
    rights: ctx.rights,
    projects,
    contractors,
    boq,
    milestones,
    photos,
    inspections,
    measures,
    bills,
    certificates,
  }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  if (b.op === 'project') {
    deny(ctx.rights.create)
    await db.query('INSERT INTO projects(society,name,budget_pkr,actor) VALUES($1,$2,$3,$4)', [
      slug,
      line(b.name, 'Project name', 120),
      whole(b.budget ?? 0, 0, 999999999),
      actor.login,
    ])
    return
  }
  if (b.op === 'contractor') {
    deny(ctx.rights.create)
    const p = await projectOf(db, slug, b.projectId)
    const vendor = b.vendorId
      ? await one(db, 'SELECT id FROM vendors WHERE society=$1 AND id=$2', [slug, key(b.vendorId)])
      : null
    if (b.vendorId) check(vendor, 'Vendor not found.', 404)
    await db.query(
      `INSERT INTO project_contractors(society,project_id,name,vendor_id) VALUES($1,$2,$3,$4)`,
      [slug, p.id, line(b.name, 'Contractor name', 120), vendor?.id || null],
    )
    return
  }
  if (b.op === 'boq') {
    deny(ctx.rights.create)
    const p = await projectOf(db, slug, b.projectId)
    const qty = whole(b.qty, 1, 999999999)
    const rate = whole(b.rate, 0, 999999999)
    await db.query(
      `INSERT INTO project_boq(society,project_id,description,qty,rate_pkr,amount_pkr) VALUES($1,$2,$3,$4,$5,$6)`,
      [slug, p.id, line(b.description, 'Description', 180), qty, rate, qty * rate],
    )
    return
  }
  if (b.op === 'milestone') {
    deny(ctx.rights.create)
    const p = await projectOf(db, slug, b.projectId)
    await db.query(
      `INSERT INTO project_milestones(society,project_id,name,due_on) VALUES($1,$2,$3,$4)`,
      [slug, p.id, line(b.name, 'Milestone', 120), b.dueOn ? dateOnly(b.dueOn) : null],
    )
    return
  }
  if (b.op === 'milestoneDone') {
    deny(ctx.rights.edit)
    const row = await one(
      db,
      'SELECT * FROM project_milestones WHERE society=$1 AND id=$2 FOR UPDATE',
      [slug, key(b.id)],
    )
    check(row, 'Milestone not found.', 404)
    await db.query(`UPDATE project_milestones SET status='Done' WHERE society=$1 AND id=$2`, [slug, row.id])
    return
  }
  if (b.op === 'photo') {
    deny(ctx.rights.create)
    const p = await projectOf(db, slug, b.projectId)
    await db.query(
      `INSERT INTO project_photos(society,project_id,label,note,actor) VALUES($1,$2,$3,$4,$5)`,
      [
        slug,
        p.id,
        line(b.label, 'Photo label', 120),
        b.note ? line(b.note, 'Note', 400) : '',
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'inspect') {
    deny(ctx.rights.create)
    const p = await projectOf(db, slug, b.projectId)
    await db.query(
      `INSERT INTO project_inspections(society,project_id,inspected_on,findings,actor) VALUES($1,$2,$3,$4,$5)`,
      [slug, p.id, dateOnly(b.date), line(b.findings, 'Findings', 500), actor.login],
    )
    return
  }
  if (b.op === 'measure') {
    deny(ctx.rights.create)
    const p = await projectOf(db, slug, b.projectId)
    await db.query(
      `INSERT INTO project_measures(society,project_id,recorded_on,description,quantity,actor)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        p.id,
        dateOnly(b.date),
        line(b.description, 'Description', 180),
        whole(b.quantity, 0, 999999999),
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'bill') {
    deny(ctx.rights.create)
    const p = await projectOf(db, slug, b.projectId)
    const amount = whole(b.amount, 0, 999999999)
    const retention = whole(b.retention ?? 0, 0, 999999999)
    check(retention <= amount, 'Retention cannot exceed the bill amount.')
    const contractor = b.contractorId
      ? await one(
          db,
          'SELECT id FROM project_contractors WHERE society=$1 AND project_id=$2 AND id=$3',
          [slug, p.id, key(b.contractorId)],
        )
      : null
    if (b.contractorId) check(contractor, 'Contractor not found.', 404)
    await db.query(
      `INSERT INTO project_bills(society,project_id,contractor_id,amount_pkr,retention_pkr,payable_pkr,billed_on,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        slug,
        p.id,
        contractor?.id || null,
        amount,
        retention,
        amount - retention,
        dateOnly(b.date),
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'certificate') {
    deny(ctx.rights.approve)
    const p = await projectOf(db, slug, b.projectId)
    await db.query(
      `INSERT INTO project_certificates(society,project_id,issued_on,note,actor) VALUES($1,$2,$3,$4,$5)`,
      [slug, p.id, dateOnly(b.date), b.note ? line(b.note, 'Note', 400) : '', actor.login],
    )
    return
  }
  if (b.op === 'complete') {
    deny(ctx.rights.approve)
    const p = await projectOf(db, slug, b.id)
    check(p.status === 'Open', 'This project is already complete.', 409)
    await db.query(`UPDATE projects SET status='Complete' WHERE society=$1 AND id=$2`, [slug, p.id])
    return
  }
  if (b.op === 'remove') {
    deny(ctx.rights.delete)
    const tables = {
      project: 'projects',
      contractor: 'project_contractors',
      boq: 'project_boq',
      milestone: 'project_milestones',
      photo: 'project_photos',
      inspect: 'project_inspections',
      measure: 'project_measures',
      bill: 'project_bills',
      certificate: 'project_certificates',
    }
    const table = tables[b.kind]
    check(table, 'Unknown record type.', 400)
    const n = await db.query(`DELETE FROM ${table} WHERE society=$1 AND id=$2`, [slug, key(b.id)])
    check(n.rowCount, 'Record not found.', 404)
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function projects(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const ctx = await context(db, slug, surface, token, !!b)
    guardModule(ctx, CODE)
    ctx.rights = rights(ctx, CODE)
    if (!b) return workspace(ctx)
    check(ctx.settings.version === b.version, 'Records changed. Refresh and try again.', 409)
    const result = await mutate(ctx, b)
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    await db.query('UPDATE societies SET revision=revision+1 WHERE slug=$1', [slug])
    return { ...(await workspace(ctx)), ...result }
  })
}

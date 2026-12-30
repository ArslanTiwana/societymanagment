import { randomUUID } from 'node:crypto'
import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows, dateOnly } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { check, line } from '../validation.mjs'
import { rights, guardModule } from '../operations/shared.mjs'
import { document, family, match } from '../membership/identity.mjs'
import { reportPdf } from './pdf.mjs'
import { modules } from '../catalog.mjs'

const CODE = '40'
const FREQ = ['Daily', 'Weekly', 'Manual']

const CATALOG = [
  { id: 'accounts', module: '02', title: 'Work accounts', headers: ['Login', 'Name', 'Kind', 'Status'] },
  { id: 'properties', module: '06', title: 'Properties', headers: ['Address', 'Holder', 'Status'] },
  { id: 'memberships', module: '07', title: 'Memberships', headers: ['Name', 'Type', 'Status', 'Identity'] },
  { id: 'bills', module: '20', title: 'Bills', headers: ['Property', 'Title', 'Charge', 'Paid', 'Status'] },
  { id: 'payments', module: '21', title: 'Payments', headers: ['Payer', 'Amount', 'Channel', 'Status', 'Paid on'] },
  { id: 'tickets', module: '26', title: 'Complaints', headers: ['Reference', 'Title', 'Status', 'Property'] },
  { id: 'employees', module: '32', title: 'Employees', headers: ['Login', 'Name', 'Job', 'Status'] },
  { id: 'orders', module: '33', title: 'Purchase orders', headers: ['Title', 'Amount', 'Status'] },
  { id: 'cases', module: '37', title: 'Legal cases', headers: ['Reference', 'Subject', 'Status'] },
  { id: 'listings', module: '39', title: 'Listings', headers: ['Title', 'Kind', 'Status', 'Address'] },
  { id: 'parcels', module: '05', title: 'Land parcels', headers: ['Mouza', 'Khasra', 'Khewat', 'Area'] },
  { id: 'files', module: '08', title: 'Booking files', headers: ['Reference', 'Category', 'Status'] },
  { id: 'assets', module: '28', title: 'Assets', headers: ['Name', 'Kind', 'Code'] },
  { id: 'projects', module: '34', title: 'Projects', headers: ['Name', 'Budget', 'Status'] },
  { id: 'fleet', module: '35', title: 'Fleet units', headers: ['Name', 'Kind', 'Registration', 'Status'] },
]

function enabled(society, module) {
  return society.modules[module] === 'Enabled'
}

function canReport(ctx, spec) {
  return enabled(ctx.society, spec.module) && can(ctx.actor, spec.module + ':View') && can(ctx.actor, '40:View')
}

function filtersOf(b = {}) {
  return {
    q: typeof b.q === 'string' ? b.q.trim().slice(0, 80) : '',
    from: b.from ? dateOnly(b.from) : '',
    to: b.to ? dateOnly(b.to) : '',
    status: b.status ? line(b.status, 'Status', 40) : '',
  }
}

async function fetchReport(ctx, spec, f) {
  const { db, slug } = ctx
  const like = '%' + f.q.replace(/%/g, '') + '%'
  if (spec.id === 'accounts') {
    return rows(
      db,
      `SELECT login,full_name,kind,status FROM access_people
       WHERE society=$1 AND ($2='' OR login ILIKE $3 OR full_name ILIKE $3)
       AND ($4='' OR status=$4) ORDER BY login LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.login, r.full_name, r.kind, r.status]))
  }
  if (spec.id === 'properties') {
    return rows(
      db,
      `SELECT p.address,u.full_name,CASE WHEN p.retired_at IS NULL THEN 'Active' ELSE 'Retired' END AS status
       FROM access_properties p JOIN access_people u ON u.id=p.holder
       WHERE p.society=$1 AND ($2='' OR p.address ILIKE $3 OR u.full_name ILIKE $3)
       AND ($4='' OR (p.retired_at IS NULL AND $4='Active') OR (p.retired_at IS NOT NULL AND $4='Retired'))
       ORDER BY p.address LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.address, r.full_name, r.status]))
  }
  if (spec.id === 'memberships') {
    return rows(
      db,
      `SELECT name,type,status,id_type FROM memberships
       WHERE society=$1 AND ($2='' OR name ILIKE $3) AND ($4='' OR status=$4)
       ORDER BY name LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.name, r.type, r.status, r.id_type || '']))
  }
  if (spec.id === 'bills') {
    return rows(
      db,
      `SELECT p.address,r.title,r.charge,r.paid,r.status FROM resident_records r
       JOIN access_properties p ON p.id=r.property
       WHERE r.society=$1 AND r.kind='Bill' AND ($2='' OR r.title ILIKE $3 OR p.address ILIKE $3)
       AND ($4='' OR r.status=$4) AND ($5='' OR r.due_at>=$5::date)
       AND ($6='' OR r.due_at<$6::date + interval '1 day')
       ORDER BY r.due_at DESC NULLS LAST LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
      f.from,
      f.to,
    ).then((list) => list.map((r) => [r.address, r.title, r.charge, r.paid, r.status]))
  }
  if (spec.id === 'payments') {
    return rows(
      db,
      `SELECT u.full_name,a.amount,a.channel,a.status,a.paid_on::text FROM access_payments a
       JOIN access_people u ON u.id=a.person
       WHERE a.society=$1 AND ($2='' OR u.full_name ILIKE $3 OR a.reference ILIKE $3)
       AND ($4='' OR a.status=$4) AND ($5='' OR a.paid_on>=$5::date)
       AND ($6='' OR a.paid_on<=$6::date)
       ORDER BY a.submitted_at DESC LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
      f.from,
      f.to,
    ).then((list) => list.map((r) => [r.full_name, r.amount, r.channel, r.status, r.paid_on]))
  }
  if (spec.id === 'tickets') {
    return rows(
      db,
      `SELECT r.reference,r.title,r.status,p.address FROM resident_records r
       JOIN access_properties p ON p.id=r.property
       WHERE r.society=$1 AND r.kind IN ('Complaint','Maintenance')
       AND ($2='' OR coalesce(r.reference,'') ILIKE $3 OR r.title ILIKE $3)
       AND ($4='' OR r.status=$4) ORDER BY r.issued_on DESC LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.reference || '', r.title, r.status, r.address]))
  }
  if (spec.id === 'employees') {
    return rows(
      db,
      `SELECT login,full_name,job,status FROM access_people
       WHERE society=$1 AND kind IN ('employee','administrator')
       AND ($2='' OR login ILIKE $3 OR full_name ILIKE $3) AND ($4='' OR status=$4)
       ORDER BY login LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.login, r.full_name, r.job || '', r.status]))
  }
  if (spec.id === 'orders') {
    return rows(
      db,
      `SELECT title,amount_pkr,status FROM purchase_orders
       WHERE society=$1 AND ($2='' OR title ILIKE $3) AND ($4='' OR status=$4)
       ORDER BY created_at DESC LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.title, r.amount_pkr, r.status]))
  }
  if (spec.id === 'cases') {
    return rows(
      db,
      `SELECT reference,subject,status FROM legal_cases
       WHERE society=$1 AND ($2='' OR reference ILIKE $3 OR subject ILIKE $3)
       AND ($4='' OR status=$4) ORDER BY created_at DESC LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.reference, r.subject, r.status]))
  }
  if (spec.id === 'listings') {
    return rows(
      db,
      `SELECT l.title,l.kind,l.status,p.address FROM community_listings l
       JOIN access_properties p ON p.id=l.property
       WHERE l.society=$1 AND ($2='' OR l.title ILIKE $3) AND ($4='' OR l.status=$4)
       ORDER BY l.created_at DESC LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.title, r.kind, r.status, r.address]))
  }
  if (spec.id === 'parcels') {
    return rows(
      db,
      `SELECT mouza,khasra,khewat,area FROM land_parcels
       WHERE society=$1 AND ($2='' OR mouza ILIKE $3 OR khasra ILIKE $3)
       ORDER BY mouza LIMIT 500`,
      slug,
      f.q,
      like,
    ).then((list) => list.map((r) => [r.mouza, r.khasra, r.khewat, r.area]))
  }
  if (spec.id === 'files') {
    return rows(
      db,
      `SELECT reference,category,status FROM booking_files
       WHERE society=$1 AND ($2='' OR reference ILIKE $3) AND ($4='' OR status=$4)
       ORDER BY created_at DESC LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.reference, r.category, r.status]))
  }
  if (spec.id === 'assets') {
    return rows(
      db,
      `SELECT name,kind,qr_code FROM infrastructure_assets
       WHERE society=$1 AND ($2='' OR name ILIKE $3 OR qr_code ILIKE $3)
       AND ($4='' OR kind=$4) ORDER BY name LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.name, r.kind, r.qr_code]))
  }
  if (spec.id === 'projects') {
    return rows(
      db,
      `SELECT name,budget_pkr,status FROM projects
       WHERE society=$1 AND ($2='' OR name ILIKE $3) AND ($4='' OR status=$4)
       ORDER BY created_at DESC LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.name, r.budget_pkr, r.status]))
  }
  if (spec.id === 'fleet') {
    return rows(
      db,
      `SELECT name,kind,registration,status FROM fleet_units
       WHERE society=$1 AND ($2='' OR name ILIKE $3 OR coalesce(registration,'') ILIKE $3)
       AND ($4='' OR status=$4) ORDER BY name LIMIT 500`,
      slug,
      f.q,
      like,
      f.status,
    ).then((list) => list.map((r) => [r.name, r.kind, r.registration || '', r.status]))
  }
  return []
}

async function ensureSettings(db, slug) {
  await db.query('INSERT INTO backup_settings(society) VALUES($1) ON CONFLICT DO NOTHING', [slug])
  return one(db, 'SELECT * FROM backup_settings WHERE society=$1', [slug])
}

async function snapshot(db, slug) {
  const cases = await rows(
    db,
    'SELECT id,reference,subject,status,notes,actor FROM legal_cases WHERE society=$1',
    slug,
  )
  const docs = await rows(
    db,
    `SELECT id,case_id,title,name,mime,encode(content,'base64') AS content,actor FROM legal_documents WHERE society=$1`,
    slug,
  )
  const posts = await rows(
    db,
    'SELECT id,title,body,status,actor FROM community_posts WHERE society=$1',
    slug,
  )
  return { society: slug, at: new Date().toISOString(), cases, documents: docs, posts }
}

async function prune(db, slug, days) {
  await db.query(
    `DELETE FROM data_backups WHERE society=$1 AND created_at<now()-($2 || ' days')::interval`,
    [slug, String(days)],
  )
}

async function maybeSchedule(ctx) {
  const { db, slug } = ctx
  const s = await ensureSettings(db, slug)
  if (s.frequency === 'Manual') return s
  const last = await one(
    db,
    'SELECT created_at FROM data_backups WHERE society=$1 ORDER BY created_at DESC LIMIT 1',
    [slug],
  )
  const hours = s.frequency === 'Daily' ? 24 : 24 * 7
  const due = !last || Date.now() - new Date(last.created_at).getTime() > hours * 3600000
  if (due) {
    const payload = await snapshot(db, slug)
    await db.query(
      `INSERT INTO data_backups(society,kind,actor,payload) VALUES($1,'Scheduled',$2,$3)`,
      [slug, 'system', payload],
    )
    await prune(db, slug, s.retain_days)
  }
  return s
}

async function workspace(ctx) {
  const { db, slug, actor, society } = ctx
  const settings = await maybeSchedule(ctx)
  const catalog = CATALOG.filter((r) => canReport(ctx, r)).map((r) => ({
    id: r.id,
    module: r.module,
    title: r.title,
    moduleName: modules[r.module],
    headers: r.headers,
  }))
  const backups = await rows(
    db,
    `SELECT id,kind,actor,created_at,(payload->>'society') AS payload_society
     FROM data_backups WHERE society=$1 ORDER BY created_at DESC LIMIT 40`,
    slug,
  )
  const batches = await rows(
    db,
    `SELECT id,kind,status,actor,created_at FROM import_batches WHERE society=$1 ORDER BY created_at DESC LIMIT 20`,
    slug,
  )
  const platform =
    actor.super
      ? await rows(
          db,
          `SELECT h.description,h.details,h.occurred_at,h.society,a.username
           FROM config_history h JOIN administrators a ON a.id=h.actor
           WHERE h.society=$1 OR ($2 AND h.society IS NULL)
           ORDER BY h.id DESC LIMIT 80`,
          slug,
          !actor.society,
        )
      : []
  const workAudit = can(actor, 'Review account log')
    ? await rows(
        db,
        `SELECT a.event,a.actor,a.at,p.login FROM access_audit a
         JOIN access_people p ON a.affected=p.id WHERE a.society=$1 ORDER BY a.id DESC LIMIT 80`,
        slug,
      )
    : []
  return {
    version: ctx.settings.version,
    rights: ctx.rights,
    settings: {
      frequency: settings.frequency,
      retainDays: settings.retain_days,
      version: settings.version,
    },
    catalog,
    backups,
    batches,
    platform,
    workAudit,
    options: { frequencies: FREQ, kinds: ['Property', 'Identity'] },
  }
}

async function runImport(ctx, b, commit) {
  deny(ctx.rights.create)
  check(['Property', 'Identity'].includes(b.kind), 'Choose Property or Identity import.')
  check(Array.isArray(b.rows) && b.rows.length >= 1 && b.rows.length <= 500, 'Import 1–500 data rows.')
  const { db, slug } = ctx
  const results = []
  const seen = new Map()
  for (const [i, raw] of b.rows.entries()) {
    const lineNo = i + 1
    const row = raw && typeof raw === 'object' ? raw : {}
    try {
      if (b.kind === 'Property') {
        const address = line(row.address, 'Address', 160)
        const holderLogin = line(row.holder, 'Holder login', 35)
        const keyAddr = address.toLowerCase()
        if (seen.has(keyAddr)) {
          results.push({
            line: lineNo,
            status: 'Duplicate',
            message: 'Matches row ' + seen.get(keyAddr) + ' in this file.',
            payload: { address, holder: holderLogin },
          })
          continue
        }
        seen.set(keyAddr, lineNo)
        const exists = await one(
          db,
          'SELECT id FROM access_properties WHERE society=$1 AND lower(address)=lower($2) AND retired_at IS NULL',
          [slug, address],
        )
        if (exists) {
          results.push({
            line: lineNo,
            status: 'Duplicate',
            message: 'A property with this address already exists in this society.',
            payload: { address, holder: holderLogin },
          })
          continue
        }
        const holder = await one(
          db,
          `SELECT id FROM access_people WHERE society=$1 AND lower(login)=lower($2)
           AND kind='owner' AND status='active'`,
          [slug, holderLogin],
        )
        check(holder, 'Holder login must be an active owner in this society.')
        results.push({
          line: lineNo,
          status: 'Ready',
          message: 'Ready to register',
          payload: { address, holder: holderLogin, holderId: holder.id },
        })
      } else {
        const name = line(row.name, 'Name', 100)
        const parsed = document(row.idType || 'CNIC', row.identity, row.idType === 'Registration')
        const identKey = family(parsed.idType) + ':' + parsed.identity
        if (seen.has(identKey)) {
          results.push({
            line: lineNo,
            status: 'Duplicate',
            message: 'Matches row ' + seen.get(identKey) + ' in this file.',
            payload: { name, ...parsed },
          })
          continue
        }
        seen.set(identKey, lineNo)
        const hit = await match({ db, slug }, parsed)
        if (hit) {
          results.push({
            line: lineNo,
            status: 'Duplicate',
            message: 'Identity already used by ' + (hit.login || hit.name) + ' in this society.',
            payload: { name, ...parsed },
          })
          continue
        }
        results.push({
          line: lineNo,
          status: 'Ready',
          message: 'Identity is unique in this society.',
          payload: { name, ...parsed },
        })
      }
    } catch (e) {
      results.push({
        line: lineNo,
        status: 'Error',
        message: e.message || 'Invalid row.',
        payload: row,
      })
    }
  }
  const batch = await one(
    db,
    `INSERT INTO import_batches(society,kind,status,actor) VALUES($1,$2,$3,$4) RETURNING *`,
    [slug, b.kind, commit ? 'Committed' : 'Preview', ctx.actor.login],
  )
  for (const r of results) {
    await db.query(
      `INSERT INTO import_rows(batch_id,society,line,status,message,payload) VALUES($1,$2,$3,$4,$5,$6)`,
      [batch.id, slug, r.line, r.status, r.message, r.payload],
    )
  }
  if (commit && b.kind === 'Property') {
    for (const r of results.filter((x) => x.status === 'Ready')) {
      await db.query(
        `INSERT INTO access_properties(society,address,holder,shares) VALUES($1,$2,$3,$4)`,
        [slug, r.payload.address, r.payload.holderId, { [r.payload.holderId]: 10000 }],
      )
    }
  }
  return { batch, rows: results }
}

async function mutate(ctx, b) {
  const { db, slug, actor, society } = ctx
  if (b.op === 'run') {
    const spec = CATALOG.find((r) => r.id === b.report)
    check(spec, 'Choose a report.')
    deny(canReport(ctx, spec))
    const filters = filtersOf(b)
    const data = await fetchReport(ctx, spec, filters)
    return { report: spec.id, title: spec.title, headers: spec.headers, rows: data, filters }
  }
  if (b.op === 'export') {
    deny(ctx.rights.export)
    const spec = CATALOG.find((r) => r.id === b.report)
    check(spec, 'Choose a report.')
    deny(canReport(ctx, spec))
    const filters = filtersOf(b)
    const data = await fetchReport(ctx, spec, filters)
    check(['excel', 'pdf'].includes(b.format), 'Choose Excel or PDF.')
    if (b.format === 'excel')
      return { report: spec.id, title: spec.title, headers: spec.headers, rows: data, format: 'excel' }
    const content = await reportPdf({
      society: slug,
      title: spec.title,
      headers: spec.headers,
      rows: data,
      filters,
    })
    return {
      format: 'pdf',
      name: slug + '-' + spec.id + '.pdf',
      mime: 'application/pdf',
      data: content.toString('base64'),
    }
  }
  if (b.op === 'preview') return runImport(ctx, b, false)
  if (b.op === 'commit') return runImport(ctx, b, true)
  if (b.op === 'backup') {
    deny(ctx.rights.create)
    const payload = await snapshot(db, slug)
    await db.query(`INSERT INTO data_backups(society,kind,actor,payload) VALUES($1,'Manual',$2,$3)`, [
      slug,
      actor.login,
      payload,
    ])
    const s = await ensureSettings(db, slug)
    await prune(db, slug, s.retain_days)
    return
  }
  if (b.op === 'restore') {
    deny(ctx.rights.approve)
    const pack = await one(db, 'SELECT * FROM data_backups WHERE society=$1 AND id=$2', [slug, key(b.id)])
    check(pack, 'Backup not found.', 404)
    const payload = pack.payload || {}
    check(payload.society === slug, 'This backup belongs to another society.', 403)
    const inboxBefore = await one(db, 'SELECT count(*)::int AS c FROM inbox_notifications WHERE society=$1', [
      slug,
    ])
    const caseMap = new Map()
    for (const c of payload.cases || []) {
      const base = String(c.reference || 'LEG')
      const ref = base.endsWith('-R') ? base : base + '-R'
      const exists = await one(db, 'SELECT id FROM legal_cases WHERE society=$1 AND reference=$2', [slug, ref])
      if (exists) {
        caseMap.set(c.id, exists.id)
        continue
      }
      const created = await one(
        db,
        `INSERT INTO legal_cases(society,reference,subject,status,notes,actor)
         VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
        [slug, ref, c.subject || 'Restored case', c.status || 'Open', c.notes || '', actor.login],
      )
      caseMap.set(c.id, created.id)
    }
    for (const d of payload.documents || []) {
      const caseId = d.case_id ? caseMap.get(d.case_id) || null : null
      if (d.case_id && !caseId) continue
      const title = (d.title || d.name || 'Restored file') + ' (restored)'
      const seen = await one(
        db,
        'SELECT 1 FROM legal_documents WHERE society=$1 AND title=$2 AND name=$3',
        [slug, title, d.name || 'file'],
      )
      if (seen || !d.content) continue
      await db.query(
        `INSERT INTO legal_documents(id,society,case_id,title,name,mime,content,actor)
         VALUES($1,$2,$3,$4,$5,$6,decode($7,'base64'),$8)`,
        [
          randomUUID(),
          slug,
          caseId,
          title,
          d.name || 'file',
          d.mime || 'application/pdf',
          d.content,
          actor.login,
        ],
      )
    }
    for (const p of payload.posts || []) {
      await db.query(
        `INSERT INTO community_posts(society,title,body,status,actor)
         SELECT $1,$2,$3,$4,$5 WHERE NOT EXISTS (
           SELECT 1 FROM community_posts WHERE society=$1 AND title=$2 AND body=$3)`,
        [slug, (p.title || 'Restored') + ' (restored)', p.body || '', p.status || 'Published', actor.login],
      )
    }
    const inboxAfter = await one(db, 'SELECT count(*)::int AS c FROM inbox_notifications WHERE society=$1', [
      slug,
    ])
    check(inboxAfter.c === inboxBefore.c, 'Restore must not send notifications.', 409)
    return { restored: true, society: slug, notices: inboxAfter.c }
  }
  if (b.op === 'settings') {
    deny(ctx.rights.edit)
    check(FREQ.includes(b.frequency), 'Choose Daily, Weekly or Manual.')
    const days = Number(b.retainDays)
    check(Number.isInteger(days) && days >= 1 && days <= 3650, 'Retention must be 1–3650 days.')
    const s = await ensureSettings(db, slug)
    check(s.version === Number(b.settingsVersion ?? s.version), 'Records changed. Refresh and try again.', 409)
    await db.query(
      `UPDATE backup_settings SET frequency=$2,retain_days=$3,version=version+1,updated_at=now() WHERE society=$1`,
      [slug, b.frequency, days],
    )
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function reports(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const ctx = await context(db, slug, surface, token, !!b)
    guardModule(ctx, CODE)
    ctx.rights = {
      ...rights(ctx, CODE),
      export: can(ctx.actor, '40:Export'),
    }
    if (q?.attachment || q?.pdf) {
      deny(ctx.rights.export)
      const spec = CATALOG.find((r) => r.id === q.report)
      check(spec && canReport(ctx, spec), 'Choose a report.')
      const filters = filtersOf(q)
      const data = await fetchReport(ctx, spec, filters)
      const content = await reportPdf({
        society: slug,
        title: spec.title,
        headers: spec.headers,
        rows: data,
        filters,
      })
      return { content, mime: 'application/pdf', name: slug + '-' + spec.id + '.pdf' }
    }
    if (!b) return workspace(ctx)
    check(ctx.settings.version === b.version, 'Records changed. Refresh and try again.', 409)
    const extra = await mutate(ctx, b)
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    if (extra?.content) return extra
    return { ...(await workspace(ctx)), ...extra }
  })
}

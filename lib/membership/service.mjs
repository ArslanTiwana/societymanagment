import { one, transaction } from '../data.mjs'
import { context, deny, finishDepartures, key, loginId, revoke, rows } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { nextMember, preview, transfer } from '../access/housing.mjs'
import { approvalCount, rights as workflowRights, decision as advanceReview } from '../org/service.mjs'
import { sync } from '../org/sync.mjs'
import { check, line } from '../validation.mjs'
import { application, contacts, document, identifier, mask, match } from './identity.mjs'

function rights(ctx) {
  const { actor, society } = ctx
  const view = (code) => society.modules[code] === 'Enabled' && can(actor, code + ':View')
  deny(view('07'))
  const grant = (action) => can(actor, '07:' + action)
  const accounts = ctx.residents && view('02')
  return {
    create: grant('Create'),
    edit: grant('Edit'),
    approve: grant('Approve'),
    reject: grant('Reject'),
    registry: view('06'),
    accounts,
    primary: !!(accounts && view('06') && grant('Edit') && can(actor, '02:Edit')),
    export: grant('Export'),
    numbers: !!(actor.super && accounts),
  }
}
async function listing(ctx) {
  const { db, slug, rights: r } = ctx
  const data = await rows(
    db,
    `SELECT m.id,m.name,m.type,m.status,m.phone,m.created,m.approved,m.reason,
 m.id_type AS "idType",m.identity, jsonb_array_length(m.representatives) AS representatives,
 CASE WHEN m.owner_id IS NULL THEN m.email ELSE p.email END AS email,p.login,
 p.digest IS NOT NULL AS issued,p.status AS "accountStatus" FROM memberships m
 LEFT JOIN access_people p ON p.society=m.society AND p.id=m.owner_id
 WHERE m.society=$1 ORDER BY m.created DESC,m.name`,
    slug,
  )
  const properties = r.registry
    ? await rows(
        db,
        `SELECT id,registry_ref AS reference,address,holder,shares,retired_at AS retired,inheritance
 FROM access_properties WHERE society=$1 ORDER BY address`,
        slug,
      )
    : []
  const cases = await rows(
    db,
    'SELECT * FROM work_items WHERE society=$1 AND membership_id IS NOT NULL AND resolved_at IS NULL',
    slug,
  )
  const reviews = new Map()
  for (const w of cases) {
    if (!ctx.org || !w.routing.steps?.length) continue
    const permit = workflowRights(ctx, w)
    const { index, steps } = w.routing
    reviews.set(w.membership_id, {
      step: steps[index],
      position: index + 1,
      total: steps.length,
      final: index + approvalCount(ctx, w) >= steps.length,
      approve: !!permit.approve,
      reject: !!permit.reject,
    })
  }
  return {
    members: data.map(({ identity, ...m }) => ({
      ...m,
      masked: mask(identity),
      review: reviews.get(m.id),
    })),
    properties,
    rights: r,
    version: ctx.settings.version,
    suggested: r.approve ? preview(ctx) : '',
  }
}
async function find(ctx, id) {
  const m = await one(ctx.db, 'SELECT * FROM memberships WHERE society=$1 AND id=$2', [ctx.slug, key(id)])
  check(m, 'Membership not found.', 404)
  return m
}
async function details(ctx, m) {
  const { db, slug, rights: r } = ctx
  const linked = m.representatives.length
    ? await rows(
        db,
        `SELECT id,id_type AS "idType",identity FROM memberships WHERE society=$1
 AND status='Approved' AND type='Individual' AND identity=ANY($2::text[])`,
        slug,
        m.representatives.map((x) => x.identity),
      )
    : []
  const representatives = m.representatives.map((x) => ({
    ...x,
    member: linked.find((p) => identifier(p) === identifier(x))?.id || null,
  }))
  const history = await rows(
    db,
    'SELECT event,note,at FROM membership_events WHERE society=$1 AND member=$2 ORDER BY id DESC',
    slug,
    m.id,
  )
  const transfers = r.registry
    ? await rows(
        db,
        `SELECT property,event,at,original,resulting FROM access_transfers
 WHERE society=$1 AND ((original->'shares') ? $2::text OR (resulting->'shares') ? $2::text) ORDER BY id DESC`,
        slug,
        m.id,
      )
    : []
  const groups = r.registry
    ? await rows(
        db,
        `SELECT property,records FROM ownership_nominees
 WHERE society=$1 AND member=$2 AND ended_at IS NULL`,
        slug,
        m.id,
      )
    : []
  return {
    identity: m.identity || '',
    representatives,
    history,
    transfers,
    nominees: groups.flatMap((g) => g.records.map((n) => ({ ...n, property: g.property }))),
  }
}
async function log(ctx, id, event, note = '') {
  await ctx.db.query('INSERT INTO membership_events(society,member,event,note) VALUES($1,$2,$3,$4)', [
    ctx.slug,
    id,
    event,
    note,
  ])
}
async function intake(ctx, id, name) {
  const { db, slug, society } = ctx
  const { charges, applications } = society.rules
  await db.query(
    `INSERT INTO work_items(society,module,membership_id,title,approval,snapshots)
 VALUES($1,'07',$2,$3,true,$4)`,
    [slug, id, 'Membership application · ' + name, { charges, applications }],
  )
  if (ctx.org) await sync(db, society)
}
async function save(ctx, b) {
  const { db, slug, rights: r } = ctx
  const edit = b.op === 'edit'
  deny(edit ? r.edit : r.create)
  const m = edit ? await find(ctx, b.id) : null
  const d = application(b, m)
  check(
    !(await match(ctx, d, m?.id)),
    'This identity is already recorded. Check the matching membership before continuing.',
    409,
  )
  if (m?.status === 'Pending')
    check(
      !(await one(
        db,
        "SELECT 1 FROM work_items WHERE society=$1 AND membership_id=$2 AND resolved_at IS NULL AND (routing->>'index')::int>0",
        [slug, m.id],
      )),
      'Review has started. Reject and resubmit to change the applicant.',
      409,
    )
  const fields = [
    slug,
    d.name,
    d.type,
    d.idType,
    d.identity,
    d.phone,
    d.email,
    JSON.stringify(d.representatives),
  ]
  if (!edit) {
    const { id } = await one(
      db,
      `INSERT INTO memberships(society,name,type,id_type,identity,phone,email,representatives,status)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,'Pending') RETURNING id`,
      fields,
    )
    await intake(ctx, id, d.name)
    await log(ctx, id, 'Application submitted')
    return { id }
  }
  await db.query(
    `UPDATE memberships SET name=$2,type=$3,id_type=$4,identity=$5,phone=$6,email=$7,
 representatives=$8,status=CASE WHEN status='Rejected' THEN 'Pending' ELSE status END,reason=NULL
 WHERE society=$1 AND id=$9`,
    [...fields, m.id],
  )
  let event = 'Application updated',
    note = ''
  if (m.status === 'Approved') {
    event = 'Member updated'
    await db.query('UPDATE access_people SET full_name=$1 WHERE society=$2 AND id=$3', [d.name, slug, m.id])
    // The organization's account is separate from any personal memberships held by its delegates.
    const delegates = (list) => list.map(identifier).sort().join('|')
    if (delegates(m.representatives) !== delegates(d.representatives)) {
      const owner = ctx.find(m.id)
      await revoke(db, m.id)
      await db.query(
        `UPDATE access_people SET digest=NULL,verified=false,email=NULL,initial=true WHERE id=$1 AND society=$2`,
        [m.id, slug],
      )
      event = 'Representatives updated'
      note = owner.issued
        ? 'Previous company access ended. Issue fresh credentials through Accounts.'
        : 'Ownership unchanged.'
    }
  } else if (m.status === 'Rejected') {
    event = 'Application resubmitted'
    await intake(ctx, m.id, d.name)
  } else
    await db.query(
      'UPDATE work_items SET title=$1 WHERE society=$2 AND membership_id=$3 AND resolved_at IS NULL',
      ['Membership application · ' + d.name, slug, m.id],
    )
  await log(ctx, m.id, event, note)
  return { id: m.id }
}
async function decide(ctx, b) {
  const approve = b.op === 'approve'
  const { rights: r, db, slug, actor } = ctx
  deny(approve ? r.approve : r.reject)
  const m = await find(ctx, b.id)
  check(m.status === 'Pending', 'Only pending applications can be decided.', 409)
  const work = await one(
    db,
    'SELECT * FROM work_items WHERE society=$1 AND membership_id=$2 AND resolved_at IS NULL FOR UPDATE',
    [slug, m.id],
  )
  check(work, 'No open membership case was found.', 409)
  const workflow = ctx.org && work.routing.steps?.length
  if (workflow) {
    const step = work.routing.steps[work.routing.index]
    const done = await advanceReview(
      ctx,
      {
        decision: approve ? 'Approve' : 'Reject',
        index: work.routing.index,
        note: 'Membership application',
      },
      work,
    )
    if (!done) {
      await log(ctx, m.id, 'Review completed', step)
      await sync(db, ctx.society)
      return { id: m.id, intermediate: true }
    }
  }
  let decision, description
  if (approve) {
    const auto = !b.login && nextMember(ctx)
    const login = auto ? auto.value : loginId(b.login)
    check(
      !ctx.people.some(
        (p) =>
          !['administrator', 'employee'].includes(p.kind) && p.login.toLowerCase() === login.toLowerCase(),
      ),
      'This membership number is already in use.',
      409,
    )
    check(
      m.identity && !(await match(ctx, { idType: m.id_type, identity: m.identity }, m.id)),
      'Check the identity before approval.',
      409,
    )
    await db.query(
      `INSERT INTO access_people(id,society,kind,full_name,login,email) VALUES($1,$2,'owner',$3,$4,$5)`,
      [m.id, slug, m.name, login, m.email],
    )
    if (auto)
      await db.query('UPDATE access_settings SET next_number=$1 WHERE society=$2', [
        auto.n + ctx.settings.step,
        slug,
      ])
    await db.query(
      `UPDATE memberships SET owner_id=id,status='Approved',approved=now(),email=NULL WHERE society=$1 AND id=$2`,
      [slug, m.id],
    )
    decision = 'Membership approved'
    description = 'Membership number ' + login
  } else {
    decision = 'Application rejected'
    description = b.reason ? line(b.reason, 'Reason', 300) : ''
    await db.query(`UPDATE memberships SET status='Rejected',reason=$1 WHERE society=$2 AND id=$3`, [
      description,
      slug,
      m.id,
    ])
  }
  if (!workflow)
    await db.query(
      `UPDATE work_items SET resolved_at=now(),resolution=$1,resolved_by=$2,resolved_staff=$3
 WHERE society=$4 AND membership_id=$5 AND resolved_at IS NULL RETURNING id`,
      [decision, actor.super ? actor.id : null, actor.super ? null : actor.id, slug, m.id],
    )
  await log(ctx, m.id, decision, description)
  return { id: m.id }
}
async function ownership(ctx, b) {
  const { rights: r, db, slug } = ctx
  deny(b.op === 'primary' ? r.primary : r.registry && r.edit)
  const m = await find(ctx, b.id)
  const p = await ctx.property(b.property)
  check(m.status === 'Approved' && p.shares[m.id], 'Choose a current holder of this property.')
  if (b.op === 'primary') {
    await transfer(ctx, { op: 'transfer', mode: 'primary', holder: m.id, property: p.id })
  } else {
    check(!p.inheritance, 'Complete inheritance before changing nominees.')
    check(ctx.find(m.id).status !== 'deceased', 'Nominations are closed for a deceased member.')
    const people = contacts(b.nominees)
    await db.query(
      'UPDATE ownership_nominees SET ended_at=now() WHERE society=$1 AND member=$2 AND property=$3 AND ended_at IS NULL',
      [slug, m.id, p.id],
    )
    if (people.length)
      await db.query(
        'INSERT INTO ownership_nominees(society,member,property,records) VALUES($1,$2,$3,$4)',
        [slug, m.id, p.id, JSON.stringify(people)],
      )
    await log(ctx, m.id, 'Nominees updated', p.registry_ref + ' · ' + people.length + ' recorded')
  }
  return { id: m.id }
}
export async function membership(pool, slug, surface, token, q = {}, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const write = !!b && b.op !== 'check'
    if (!write) await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
    const ctx = await context(db, slug, surface, token, write)
    ctx.rights = rights(ctx)
    if (!b) return q.item ? details(ctx, await find(ctx, q.item)) : listing(ctx)
    check(
      b.version === ctx.settings.version,
      'These records changed. Refresh the page and review your changes.',
      409,
    )
    let result
    switch (b.op) {
      case 'check': {
        const id = b.id ? (await find(ctx, b.id)).id : null
        return {
          match:
            (await match(ctx, document(b.idType, b.identity, b.idType === 'Registration'), id)) || null,
        }
      }
      case 'apply':
      case 'edit':
        result = await save(ctx, b)
        break
      case 'approve':
      case 'reject':
        result = await decide(ctx, b)
        break
      case 'primary':
      case 'nominees':
        result = await ownership(ctx, b)
        break
      default:
        check(false, 'Unknown membership operation.')
    }
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return result
  })
}

import { powers } from '../org/model.mjs'
import { one, matches } from '../data.mjs'
import { codes } from '../catalog.mjs'
import { check, line } from '../validation.mjs'
import { actions, special, personnel, can, effective, active } from './policy.mjs'
import {
  loginId,
  logWork,
  deny,
  issue,
  revoke,
  rows,
  generate,
  dateOnly,
  key,
  number,
  finishDepartures,
} from './core.mjs'
import { setPrimary, storeOrg } from '../org/model.mjs'

const permissions = new Set([...special, ...codes.flatMap((c) => actions.map((a) => c + ':' + a))])
function roleSet(ctx, b) {
  check(
    Array.isArray(b.roles) && b.roles.every((id) => ctx.roles.some((r) => r.id === id)),
    'Choose valid roles.',
  )
  check(
    b.overrides &&
      typeof b.overrides === 'object' &&
      !Array.isArray(b.overrides) &&
      Object.entries(b.overrides).every(([k, v]) => permissions.has(k) && typeof v === 'boolean'),
  )
  return [[...new Set(b.roles)], b.overrides]
}
export async function staff(ctx, b) {
  const { db, slug, actor } = ctx
  if (b.op === 'role') {
    deny(actor.super)
    check(
      Array.isArray(b.permissions) && b.permissions.every((p) => permissions.has(p)),
      'Invalid permissions.',
    )
    const name = line(b.name, 'Role name', 65)
    if (!b.id) {
      await db.query('INSERT INTO access_roles(society,name,permissions) VALUES($1,$2,$3)', [
        slug,
        name,
        JSON.stringify([...new Set(b.permissions)]),
      ])
    } else {
      const current = ctx.roles.find((r) => r.id === b.id)
      check(current, 'Role not found.')
      await db.query('UPDATE access_roles SET name=$1,permissions=$2 WHERE id=$3', [
        name,
        JSON.stringify([...new Set(b.permissions)]),
        current.id,
      ])
      for (const p of ctx.people.filter((p) => p.roles.includes(b.id) && p.status !== 'ended')) {
        await revoke(db, p.id)
        await logWork(ctx, p.id, 'Permissions changed')
      }
    }
    return
  }
  if (b.op === 'employee') {
    deny(ctx.manage)
    const hired = await one(
      db,
      `INSERT INTO access_people(society,kind,full_name,login,job)
    VALUES($1,'employee',$2,$3,$4) RETURNING id`,
      [slug, line(b.name, 'Full name'), loginId(b.login), line(b.job, 'Position')],
    )
    if (ctx.org) {
      setPrimary(ctx.org, hired.id, b.department)
      await storeOrg(db, slug, ctx.org)
    }
    return
  }
  const p = ctx.find(b.id)
  deny(personnel.includes(p.kind) && p.status !== 'ended')
  if (b.op === 'leave') {
    deny(actor.super)
    check(['Resignation', 'Retirement', 'Termination'].includes(b.reason), 'Select a reason.')
    await db.query('UPDATE access_people SET end_date=$1,end_reason=$2 WHERE id=$3', [
      dateOnly(b.date),
      b.reason,
      p.id,
    ])
    await finishDepartures(db, slug)
    return
  }
  if (b.op === 'privileges') {
    deny(actor.super && p.issued)
    const [roles, overrides] = roleSet(ctx, b)
    await db.query('UPDATE access_people SET roles=$1,overrides=$2 WHERE id=$3', [roles, overrides, p.id])
    await revoke(db, p.id)
    await logWork(ctx, p.id, 'Permissions changed')
    return
  }
  deny(ctx.manage && !p.issued && (actor.super || b.kind === 'employee'))
  check(personnel.includes(b.kind))
  const [roles, overrides] = actor.super ? roleSet(ctx, b) : [[], {}]
  await db.query('UPDATE access_people SET kind=$1,roles=$2,overrides=$3 WHERE id=$4', [
    b.kind,
    roles,
    overrides,
    p.id,
  ])
  const secret = generate()
  await issue(db, p.id, secret)
  await logWork(ctx, p.id, 'Created')
  return { login: p.login, secret }
}

export async function credential(ctx, b) {
  const { db, actor, slug } = ctx
  if (b.op === 'change') {
    deny(!actor.super)
    const current = await one(db, 'SELECT digest FROM access_people WHERE id=$1', [actor.id])
    check(
      typeof b.current === 'string' &&
        b.current.length <= 256 &&
        (await matches(b.current, current.digest)),
      'Incorrect current password.',
    )
    check(b.current !== b.password, 'Use a different password.')
    await issue(db, actor.id, b.password, false)
    return { signedOut: true }
  }
  const p = ctx.find(b.id)
  const work = personnel.includes(p.kind)
  deny(!['deceased', 'ended'].includes(p.status))
  if (b.op === 'issueOwner') {
    ctx.office('Create')
    deny(p.kind === 'owner' && !p.issued)
    check(
      await one(db, 'SELECT 1 FROM access_properties WHERE holder=$1 AND retired_at IS NULL', [p.id]),
      'Only a primary owner can receive credentials.',
    )
    await issue(db, p.id, b.password)
    return { login: p.login }
  }
  check(p.issued, 'Issue a login first.')
  if (work) deny(actor.super || (ctx.manage && p.kind === 'employee' && actor.id !== p.id))
  else if (actor.kind === 'owner') {
    deny(['family', 'renter'].includes(p.kind) && b.op === 'reset')
    deny(
      await one(
        db,
        `SELECT 1 FROM access_links l JOIN access_properties p ON p.id=l.property
     WHERE l.person=$1 AND p.holder=$2 AND p.society=$3 AND l.state IN ('active','vacated')`,
        [p.id, actor.id, slug],
      ),
    )
  } else ctx.office('Edit')
  if (b.op === 'suspend' || b.op === 'restore') {
    const suspend = b.op === 'suspend'
    check(p.status === (suspend ? 'active' : 'suspended'), 'This account cannot change state.')
    if (!work && !suspend) {
      const valid =
        p.kind === 'owner'
          ? await one(db, 'SELECT 1 FROM access_properties WHERE holder=$1 AND retired_at IS NULL', [p.id])
          : await one(db, "SELECT 1 FROM access_links WHERE person=$1 AND state IN ('active','vacated')", [
              p.id,
            ])
      check(valid, 'An active property assignment is required.')
    }
    await db.query('UPDATE access_people SET status=$1 WHERE id=$2', [
      suspend ? 'suspended' : 'active',
      p.id,
    ])
    await revoke(db, p.id)
    if (suspend && work) await logWork(ctx, p.id, 'Suspended')
    return
  }
  if (p.kind === 'owner') check(b.identity === true, 'Confirm the owner’s identity first.')
  const secret = generate()
  await issue(db, p.id, secret)
  return { login: p.login, secret }
}
export async function task(ctx, b) {
  const { actor, db, slug } = ctx
  const row = await one(
    db,
    'SELECT * FROM work_items WHERE society=$1 AND id=$2 AND resolved_at IS NULL FOR UPDATE',
    [slug, number(b.id, 1, 2147483647)],
  )
  check(row, 'This work item is no longer pending.', 409)
  check(!row.membership_id, 'Review this application in Membership & ownership.', 409)
  check(!row.case_id, 'Use the original application to review this request.', 409)
  check(!row.booking_id, 'Review this application in Booking & allotment.', 409)
  check(!row.routing.steps?.length, 'Use the departmental approval workflow.', 409)
  deny(ctx.society.modules[row.module] === 'Enabled')
  if (b.op === 'assignTask') {
    deny(actor.super || (ctx.admin && can(actor, 'Reassign work') && can(actor, row.module + ':View')))
    check(!row.escalated, 'Escalated approvals must be decided by the Society Super Admin.')
    if (b.assignee) {
      const p = ctx.find(b.assignee),
        perms = powers(ctx.org, p, ctx.people, ctx.roles).permissions
      deny(personnel.includes(p.kind) && active(p) && perms.includes(row.module + ':View'))
      check(!b.approval || perms.includes(row.module + ':Approve'), 'Choose an authorized approver.')
    } else check(!b.approval, 'Choose an approver.')
    await db.query('UPDATE work_items SET assigned_to=$1,approval=$2 WHERE id=$3', [
      b.assignee || null,
      Boolean(b.approval),
      row.id,
    ])
    await db.query('INSERT INTO work_handover(item,previous,assigned) VALUES($1,$2,$3)', [
      row.id,
      row.assigned_to,
      b.assignee || null,
    ])
    return
  }
  const action = row.approval ? b.decision : 'Edit'
  check(['Approve', 'Reject'].includes(action) || !row.approval, 'Choose an approval decision.')
  deny(
    (!row.approval || actor.super || (!row.escalated && row.assigned_to === actor.id)) &&
      can(actor, row.module + ':View') &&
      can(actor, row.module + ':' + action),
  )
  const resolution = (row.approval ? action + ' · ' : '') + line(b.note, 'Decision note', 260)
  await db.query(
    'UPDATE work_items SET resolved_at=now(),resolution=$1,resolved_by=$2,resolved_staff=$3 WHERE id=$4',
    [resolution, actor.super ? actor.id : null, actor.super ? null : actor.id, row.id],
  )
}

import { one } from '../data.mjs'
import { active } from '../access/policy.mjs'
import { directory, rows } from '../access/core.mjs'
import {
  today,
  readOrg,
  storeOrg,
  notify,
  history,
  assignment,
  workPeople,
  openTeams,
  currentTeams,
  getTeam,
  match,
  distribute,
  approval,
  enabledOrg,
} from './model.mjs'

export async function invalidate(db, ids) {
  if (ids.length) await db.query('DELETE FROM access_sessions WHERE person=ANY($1)', [ids])
}
export async function handover(db, w, target) {
  if (w.assigned_to === target) return
  await db.query('INSERT INTO work_handover(item,previous,assigned) VALUES($1,$2,$3)', [
    w.id,
    w.assigned_to,
    target,
  ])
  w.assigned_to = target
}

// Call under the society write lock. Link both intake channels to the same queue.
// A service withdrawal, move-out or office resolution closes its counterpart.
async function reconcileRequests(db, slug, modules) {
  await db.query(
    `UPDATE resident_records r SET status='Closed' FROM work_items w
 WHERE w.society=$1 AND r.society=w.society AND w.request_id=r.id AND w.resolved_at IS NOT NULL
 AND r.status IN ('Open','In progress')`,
    [slug],
  )
  await db.query(
    `UPDATE work_items w SET resolved_at=now(),resolution=r.status FROM resident_records r
 WHERE w.society=$1 AND r.society=w.society AND w.request_id=r.id AND w.resolved_at IS NULL
 AND r.status NOT IN ('Open','In progress')`,
    [slug],
  )
  const intake = Object.keys(modules).filter((k) => modules[k] === 'Enabled')
  await db.query(
    `INSERT INTO work_items(society,module,title,snapshots,request_id,routing)
 SELECT r.society,CASE WHEN kind IN ('Maintenance','Complaint') THEN '26' ELSE '39' END,
 r.title,'{}',r.id,jsonb_build_object('rule',r.category_id) FROM resident_records r WHERE r.society=$1 AND r.status IN ('Open','In progress')
 AND kind IN ('Maintenance','Complaint','Home visit','Booking') AND (CASE WHEN kind IN ('Maintenance','Complaint') THEN '26' ELSE '39' END)=ANY($2)
 AND NOT EXISTS(SELECT 1 FROM work_items w WHERE w.request_id=r.id) ORDER BY r.id ON CONFLICT DO NOTHING`,
    [slug, intake],
  )
}
export async function sync(db, society, o = null, force = false) {
  const slug = society.slug
  o ??= await readOrg(db, slug)
  if (!o) return
  const before = JSON.stringify(o)
  const people = workPeople(await directory(db, slug))
  const valid = (id) => people.some((p) => p.id === id && active(p))
  for (const p of people) o.staff[p.id] ??= assignment(o.defaultId)
  const day = today()
  const revoke = []
  for (const d of currentTeams(o)) {
    const c = d.cover
    if (c && (!valid(c.id) || !valid(d.head))) {
      revoke.push(c.id)
      await history(db, slug, 'System', 'Coverage ended · account unavailable', {
        department: d.name,
        head: d.head,
        cover: c,
      })
      d.cover = null
    } else if (c && c.start <= day) {
      if (!c.started) {
        c.started = true
        revoke.push(c.id)
      }
      if (c.end < day && !c.extended) {
        c.extended = true
        await notify(
          db,
          slug,
          ['super', d.head, c.id],
          d.name + ' · Acting appointment extended until the department head returns to duty.',
        )
      }
    }
    if (d.head && !valid(d.head)) d.head = null
    for (const u of d.units)
      if (u.supervisor && !valid(u.supervisor)) {
        u.supervisor = null
        u.away = false
      }
  }
  await invalidate(db, revoke)
  if (enabledOrg(society)) {
    await reconcileRequests(db, slug, society.modules)
    const jobs = await rows(
      db,
      `SELECT w.*,r.kind FROM work_items w LEFT JOIN resident_records r ON w.request_id=r.id
 WHERE w.society=$1 AND w.resolved_at IS NULL ORDER BY w.id`,
      slug,
    )
    const roles = jobs.length ? await rows(db, 'SELECT * FROM access_roles WHERE society=$1', slug) : []
    for (const w of jobs) {
      const incoming = !w.department_id
      const d = incoming ? match(o, w) : getTeam(o, w.department_id)
      const a = approval(o, people, roles, d, w)
      let target = w.assigned_to
      let escalated = w.escalated
      if (a) {
        target = a.assigned_to
        escalated = a.escalated
      } else if (
        incoming &&
        !target &&
        !w.approval &&
        ['Round-robin', 'Lowest workload'].includes(d.method)
      ) {
        target = distribute(o, d, w, people, roles, jobs)
        if (!target)
          await notify(
            db,
            slug,
            [d.head || 'super', d.cover?.started ? d.cover.id : null],
            d.name + ' · No available employee for case #' + w.id + '. Review the unassigned queue.',
          )
      }
      if (!incoming && target === w.assigned_to && escalated === w.escalated && d.name === w.department)
        continue
      await handover(db, w, target)
      w.approval = !!a || w.approval
      await db.query(
        `UPDATE work_items SET department_id=$2,department=$3,unit_id=$4,routing=$5,assigned_to=$6,approval=$7,escalated=$8
 WHERE id=$1`,
        [w.id, d.id, d.name, w.unit_id, w.routing, target, w.approval, escalated],
      )
    }
  }
  if (force || JSON.stringify(o) !== before) await storeOrg(db, slug, o)
}

// Calendar changes are materialized before the first portal read/write of the day.
// No dependence on attendance or on a scheduled job running at midnight.
export async function advance(db, slug, departed = false) {
  const row = await one(
    db,
    `SELECT s.slug,s.modules,o.state FROM societies s JOIN organizations o ON o.society=s.slug
 WHERE s.slug=$1 AND ($2 OR EXISTS (SELECT 1 FROM jsonb_array_elements(o.state->'teams') d
 WHERE (d#>>'{cover,start}'<=$3 AND d#>>'{cover,started}' IS NULL)
 OR (d#>>'{cover,end}'<$3 AND d#>>'{cover,extended}' IS NULL))) FOR UPDATE OF s`,
    [slug, departed, today()],
  )
  if (!row) return
  await sync(db, row)
  if (!departed) await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
}

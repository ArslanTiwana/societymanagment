import { fresh, storeOrg, readOrg, enabledOrg, currentTeams } from './org/model.mjs'
import { sync } from './org/sync.mjs'
import { finishDepartures } from './access/core.mjs'
import { codes, modules, options, states, defaults, ruleNames, isApplication } from './catalog.mjs'
import { readdress } from './land/location.mjs'
import { check, line, profile, slug, validateRule, Invalid } from './validation.mjs'
import { one, transaction, authenticate, appoint, reset, changePassword } from './data.mjs'

function platformOnly(actor) {
  check(!actor.society, 'Only the Platform Super Admin can make this change.', 403)
}
function current(expected, actual) {
  check(expected === actual, 'This record changed. Refresh before saving again.', 409)
}
function scope(actor, name) {
  check(!actor.society || actor.society === name, 'This society is outside your access.', 403)
}
async function audit(c, actor, society, description, details = {}) {
  await c.query('INSERT INTO config_history(actor,society,description,details) VALUES($1,$2,$3,$4)', [
    actor.id,
    society,
    description,
    JSON.stringify(details),
  ])
}
export async function createSociety(c, actor, input, rules = defaults, installing = false) {
  platformOnly(actor)
  const name = slug(input.slug)
  const config = profile(input.profile)
  const availability = Object.fromEntries(codes.map((code) => [code, 'Enabled']))
  const features = Object.fromEntries(
    Object.entries(options).map(([code, opts]) => [
      code,
      Object.fromEntries(Object.keys(opts).map((key) => [key, key !== 'police'])),
    ]),
  )
  const result = await one(
    c,
    `INSERT INTO societies(slug,profile,modules,features,rules)
    VALUES($1,$2,$3,$4,$5) RETURNING *`,
    [name, config, availability, features, rules],
  )
  await c.query('INSERT INTO land_settings(society) VALUES ($1)', [name])
  await c.query('INSERT INTO access_settings(society) VALUES ($1)', [name])
  await c.query('INSERT INTO billing_settings(society) VALUES ($1)', [name])
  await c.query('INSERT INTO backup_settings(society) VALUES ($1) ON CONFLICT DO NOTHING', [name])
  if (!installing) await storeOrg(c, name, fresh())
  const officer = await appoint(c, name, input.username, input.password)
  await audit(c, actor, name, 'Society created', { name: config.name, administrator: officer.username })
  return result
}
export async function submitWork(c, s, module, title, intake = {}) {
  check(s.modules[module] === 'Enabled', 'Enable this module before opening a case.', 409)
  const snapshots = isApplication(module)
    ? { charges: s.rules.charges, applications: s.rules.applications }
    : module === '26'
      ? { complaints: s.rules.complaints }
      : {}
  const created = await one(
    c,
    'INSERT INTO work_items(society,module,title,snapshots,routing) VALUES($1,$2,$3,$4,$5) RETURNING id',
    [s.slug, module, line(title, 'Case title', 150), snapshots, intake],
  )
  if (enabledOrg(s)) await sync(c, s)
  return created
}

async function update(c, a, s, action, b) {
  const log = (text, details) => audit(c, a, s.slug, text, details)
  if (action === 'profile') {
    const next = profile(b.profile)
    const changed = Object.keys(next).filter((k) => s.profile[k] !== next[k])
    check(changed.length, 'No changes to the office profile.')
    s.profile = next
    await log('Office profile updated', { fields: changed })
  } else if (action === 'modules') {
    platformOnly(a)
    const code = b.code
    check(
      codes.includes(code) && code !== '01' && states.includes(b.state),
      'Choose a configurable module and state.',
    )
    if (['02', '03'].includes(code) && b.state !== 'Enabled') {
      const org = await readOrg(c, s.slug)
      if (org && enabledOrg(s)) {
        check(
          !currentTeams(org).some((d) => d.cover || d.state === 'Retiring' || d.units.some((u) => u.away)),
          'Complete department handovers before deactivation.',
          409,
        )
        if (code === '03')
          check(
            !(await one(
              c,
              'SELECT 1 FROM work_items WHERE society=$1 AND resolved_at IS NULL AND department_id IS NOT NULL LIMIT 1',
              [s.slug],
            )),
            'Resolve pending departmental work before deactivation.',
            409,
          )
      }
    }
    const before = s.modules[code]
    if (b.state !== 'Enabled') {
      const pending = await one(
        c,
        'SELECT count(*)::int AS count FROM work_items WHERE society=$1 AND module=$2 AND resolved_at IS NULL',
        [s.slug, code],
      )
      check(!pending.count, `Resolve ${pending.count} open case(s) before deactivating this module.`, 409)
    }
    if (b.state !== 'Enabled') {
      const blocking = await one(
        c,
        `SELECT 1 FROM resident_records WHERE society=$1 AND status IN ('Open','In progress','Confirmed')
        AND (CASE kind WHEN 'Maintenance' THEN '26' WHEN 'Complaint' THEN '26' WHEN 'Booking' THEN '39'
          WHEN 'Home visit' THEN '39' WHEN 'Bill' THEN '20' END)=$2 LIMIT 1`,
        [s.slug, code],
      )
      check(!blocking, 'Resolve household work for this module before deactivation.', 409)
      if (['20', '21'].includes(code))
        check(
          !(await one(c, "SELECT 1 FROM access_payments WHERE society=$1 AND status='Pending'", [s.slug])),
          'Review pending payments first.',
          409,
        )
      if (code === '02') {
        check(
          !(await one(c, "SELECT 1 FROM access_links WHERE society=$1 AND state IN ('confirm','vacated')", [
            s.slug,
          ])),
          'Finish pending handovers before deactivation.',
          409,
        )
        await c.query(
          'DELETE FROM access_sessions WHERE person IN (SELECT id FROM access_people WHERE society=$1)',
          [s.slug],
        )
      }
    }
    s.modules[code] = b.state
    if (code === '03' && enabledOrg(s)) await sync(c, s)
    await c.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [s.slug])
    await log(modules[code] + ' · ' + b.state, { code, before, after: b.state })
  } else if (action === 'features') {
    const { code, key, enabled } = b
    check(
      codes.includes(code) &&
        options[code] &&
        Object.hasOwn(options[code], key) &&
        typeof enabled === 'boolean',
    )
    check(s.modules[code] === 'Enabled', 'This module is unavailable.', 409)
    s.features[code][key] = enabled
    await log(options[code][key] + (enabled ? ' enabled' : ' disabled'), { code, key, enabled })
  } else if (action === 'rules') {
    const { key, value, policy } = b
    const module = { properties: '06', complaints: '26' }[key]
    if (module) check(s.modules[module] === 'Enabled', 'This module is unavailable.', 409)
    const next = validateRule(key, value)
    if (key === 'properties' && JSON.stringify(s.rules.properties.levels) !== JSON.stringify(next.levels)) {
      await readdress(c, s.slug, next.levels)
      await c.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [s.slug])
      await c.query('UPDATE land_settings SET version=version+1 WHERE society=$1', [s.slug])
    }
    const details = { category: key, before: s.rules[key], after: next }
    check(JSON.stringify(next) !== JSON.stringify(s.rules[key]), 'Change a value before publishing.')
    if (['charges', 'applications'].includes(key)) {
      check(['pending', 'future'].includes(policy), 'Choose which applications will follow this change.')
      details.policy = policy
      if (policy === 'pending') {
        // Patch only this rule. Never replace the other snapshots on the same case.
        const updated = await c.query(
          `UPDATE work_items SET snapshots=jsonb_set(snapshots,ARRAY[$1::text],$2::jsonb)
          WHERE society=$3 AND resolved_at IS NULL AND snapshots ? $1`,
          [key, JSON.stringify(next), s.slug],
        )
        details.affected = updated.rowCount
      }
    }
    s.rules[key] = next
    await log(ruleNames[key] + ' published', details)
  } else if (action === 'administrator') {
    platformOnly(a)
    const old = await one(
      c,
      'SELECT id,username FROM administrators WHERE society=$1 AND retired_at IS NULL FOR UPDATE',
      [s.slug],
    )
    if (b.operation === 'reset') {
      await reset(c, old.id, b.password, true)
    } else {
      check(b.operation === 'replace')
      await c.query('UPDATE administrators SET retired_at=now() WHERE id=$1', [old.id])
      await c.query('DELETE FROM sessions WHERE principal=$1', [old.id])
      const next = await appoint(c, s.slug, b.username, b.password)
      await log('Society Super Admin replaced', { previous: old.username, administrator: next.username })
    }
  } else if (action === 'work') {
    if (b.operation === 'submit') {
      check(codes.includes(b.module) && b.module !== '01')
      await submitWork(c, s, b.module, b.title)
    } else {
      check(b.operation === 'resolve' && Number.isSafeInteger(b.id))
      const item = await one(
        c,
        `UPDATE work_items SET resolved_at=now(),resolved_by=$1,resolution=$2
        WHERE society=$3 AND id=$4 AND resolved_at IS NULL AND membership_id IS NULL
          AND booking_id IS NULL AND case_id IS NULL AND NOT approval RETURNING id`,
        [a.id, line(b.resolution, 'Resolution', 300), s.slug, b.id],
      )
      check(item, 'This case is no longer open or needs approval in the work queue.', 409)
      if (enabledOrg(s)) await sync(c, s)
    }
    await c.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [s.slug])
  } else throw new Invalid('Unknown operation.', 404)
}
export async function mutate(db, token, path, input) {
  return transaction(db, async (c) => {
    const a = await authenticate(c, token, true)
    check(a, 'Sign in to continue.', 401)
    if (path === 'password') {
      await changePassword(c, a, input)
      return { signedOut: true }
    }
    if (path === 'platform') {
      platformOnly(a)
      const before = await one(c, 'SELECT * FROM platform WHERE singleton FOR UPDATE')
      current(input.revision, before.revision)
      const name = line(input.name, 'Platform name', 80)
      check(name !== before.name, 'Enter a different platform name.')
      await c.query('UPDATE platform SET name=$1,revision=revision+1 WHERE singleton', [name])
      await audit(c, a, null, 'Platform renamed', { before: before.name, after: name })
      return { name }
    }
    if (path === 'societies') return { slug: (await createSociety(c, a, input)).slug }
    const parts = path.split('/')
    check(parts.length === 3 && parts[0] === 'societies', 'Unknown action.', 404)
    const name = slug(parts[1])
    scope(a, name)
    const society = await one(c, 'SELECT * FROM societies WHERE slug=$1 FOR UPDATE', [name])
    check(society, 'Society not found.', 404)
    current(input.revision, society.revision)
    await update(c, a, society, parts[2], input)
    return one(
      c,
      `UPDATE societies SET profile=$2,modules=$3,features=$4,rules=$5,
      revision=revision+1 WHERE slug=$1 RETURNING revision`,
      [name, society.profile, society.modules, society.features, society.rules],
    )
  })
}

export async function portal(db, name) {
  if (!name) return one(db, 'SELECT name FROM platform WHERE singleton')
  return one(
    db,
    `SELECT profile->>'name' AS name,profile->>'logo' AS logo,
    profile->>'accent' AS accent,profile->>'primary' AS primary FROM societies WHERE slug=$1`,
    [name],
  )
}
export async function workspace(db, token, selected) {
  return transaction(db, async (c) => {
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
    const actor = await authenticate(c, token)
    check(actor, 'Sign in to continue.', 401)
    if (selected) scope(actor, selected)
    const platform = await one(c, 'SELECT name,revision FROM platform WHERE singleton')
    const { rows: directory } = await c.query(
      `SELECT s.slug,s.profile->>'name' AS name,s.profile->>'city' AS city,
      a.username,(SELECT count(*)::int FROM work_items WHERE society=s.slug AND resolved_at IS NULL) AS pending,
      (SELECT count(*)::int FROM jsonb_each_text(s.modules) WHERE value='Enabled') AS enabled
      FROM societies s JOIN administrators a ON a.society=s.slug AND a.retired_at IS NULL
      WHERE $1::text IS NULL OR s.slug=$1 ORDER BY s.created_at,s.slug`,
      [actor.society],
    )
    const name = selected || directory[0]?.slug
    const society = await one(c, 'SELECT * FROM societies WHERE slug=$1', [name])
    check(society, 'Society not found.', 404)
    await finishDepartures(c, name)
    const { rows: officers } = await c.query(
      `SELECT username,created_at,retired_at FROM administrators WHERE society=$1
      ORDER BY created_at DESC`,
      [name],
    )
    const { rows: work } = await c.query(
      `SELECT w.*,COALESCE(a.username,p.login) AS closed_by FROM work_items w
      LEFT JOIN administrators a ON w.resolved_by=a.id LEFT JOIN access_people p ON w.resolved_staff=p.id WHERE w.society=$1
      ORDER BY w.resolved_at IS NULL DESC,w.id DESC`,
      [name],
    )
    const { rows: history } = await c.query(
      `SELECT h.id,h.description,h.details,h.occurred_at,a.username,h.society
      FROM config_history h JOIN administrators a ON a.id=h.actor
      WHERE h.society=$1 OR ($2::boolean AND h.society IS NULL) ORDER BY h.id DESC`,
      [name, !actor.society],
    )
    return { platform, actor, directory, society, officers, work, history }
  })
}

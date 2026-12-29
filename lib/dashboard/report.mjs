import { one } from '../data.mjs'
import { can, active, personnel } from '../access/policy.mjs'
import { rows, deny, dateOnly } from '../access/core.mjs'
import { check } from '../validation.mjs'
import { applicationLink, codes, modules } from '../catalog.mjs'
import { today } from '../org/model.mjs'
import { leading } from '../org/options.mjs'
import { readings } from './seed.mjs'
import { widgets, queues, monthStart, breakdowns, dayLabel } from './options.mjs'
import { progress, rate, sum, groups, classify } from './metrics.mjs'
import { financial } from './financial.mjs'

export function authorize(ctx) {
  const { actor, society } = ctx
  deny(
    ctx.surface !== 'resident' &&
      society.modules['04'] === 'Enabled' &&
      actor.overrides?.['04:View'] !== false,
  )
  return (code, action = 'View') =>
    society.modules[code] === 'Enabled' && can(actor, code + ':View') && can(actor, code + ':' + action)
}
export function mergeLayout(saved, allowed) {
  const order = saved?.ordering || []
  const valid = order.filter((id) => allowed.includes(id))
  return {
    order: [...valid, ...allowed.filter((id) => !order.includes(id))],
    hidden: (saved?.hidden || []).filter((id) => allowed.includes(id)),
    version: saved?.version || 1,
  }
}
export const principal = (ctx) => ctx.surface + ':' + ctx.actor.id
export async function report(ctx, q = {}) {
  const { db, slug, actor, people, org, society } = ctx,
    has = authorize(ctx),
    day = today()
  const from = dateOnly(q.from || monthStart(day)),
    to = dateOnly(q.to || day)
  check(from <= to && to <= day && from >= '1900-01-01', 'Choose a date range ending no later than today.')
  const multi = org?.teams.filter((d) => d.state === 'Active').length > 1
  const sections = {},
    details = new Map(),
    blocks = new Set(),
    critical = [],
    charts = {}
  const view = {
    levels: society.rules.properties.levels,
    day,
    from,
    to,
    multi,
    sections,
    charts,
    critical,
    version: ctx.settings.version,
    canAlert: actor.super && has('38'),
    sample: slug === 'foechs',
  }
  const add = (
    section,
    key,
    label,
    items,
    value = items.length,
    format = 'count',
    sub = '',
    extra = {},
  ) => {
    const metric = { key, label, value, format, sub, ...extra }
    ;(sections[section] ??= []).push(metric)
    details.set(key, { metric, items, section })
    return metric
  }
  const scoped = (block) => {
    if (!view.levels.includes('Block')) return true
    if (block) blocks.add(block)
    return !q.block || block === q.block
  }
  const names = new Map(people.map((p) => [p.id, p.name]))
  const name = (id) => names.get(id)
  const historyProps =
    has('06') || has('20') || has('21')
      ? (
          await rows(
            db,
            `SELECT id,address,holder,shares,facts,location,retired_at, EXISTS(SELECT 1 FROM service_cases s WHERE s.society=$1 AND s.module='09' AND s.property=p.id AND (s.closed_at IS NULL OR s.issued IS NOT NULL)) AS managed FROM access_properties p WHERE society=$1 ORDER BY address`,
            slug,
          )
        )
          .map(classify)
          .filter((p) => scoped(p.block))
      : []
  const props = historyProps.filter((p) => !p.retired_at)
  const links = has('14')
    ? await rows(
        db,
        `SELECT id,person,property,portion,starts::text,state FROM access_links WHERE society=$1 AND state IN ('active','vacated') AND starts IS NOT NULL`,
        slug,
      )
    : []
  const leases = new Set(
    links.filter((l) => l.state === 'active' && l.starts <= day).map((l) => l.property),
  )
  const staffEnabled = has('02') && ctx.manage
  const propertyRows = props.map((p) => {
    const f = p.facts
    return {
      id: p.id,
      title: p.address,
      sub: [f.type, f.size, p.status, f.portions > 1 ? f.occupied + ' / ' + f.portions + ' portions' : null]
        .filter(Boolean)
        .join(' · '),
      value: has('14') && leases.has(p.id) ? 'Rented' : '',
      action: 'property',
      facts: { ...f, managed: has('09') && p.managed, awaiting: has('09') ? f.awaiting : undefined },
      edit: ctx.admin && has('06', 'Edit'),
      access: ctx.residents && has('02'),
    }
  })
  if (has('06')) {
    const select = (fn) => propertyRows.filter((r, i) => fn(props[i]))
    const residential = props.filter((p) => p.residential),
      occupied = select((p) => p.residential && p.occupied),
      build = select((p) => p.buildable),
      complete = select((p) => p.complete)
    const partial = select((p) => p.residential && p.partial)
    const split = residential.filter((p) => p.facts.portions > 1 && p.facts.occupied != null)
    const ratio = rate(occupied.length, residential.length)
    add(
      'properties',
      'registered',
      'Registered properties',
      propertyRows,
      props.length,
      'count',
      residential.length +
        ' residential · ' +
        select((p) => p.facts.type === 'Commercial').length +
        ' commercial',
    )
    add(
      'properties',
      'occupancy',
      'Residential occupancy',
      occupied,
      ratio,
      'percent',
      occupied.length + ' of ' + residential.length + ' properties',
    )
    add(
      'properties',
      'vacant',
      'Vacant plots',
      select((p) => p.status === 'Vacant plot'),
    )
    add(
      'properties',
      'building',
      'Under construction',
      select((p) => p.status === 'Under construction'),
    )
    add(
      'properties',
      'unoccupied',
      'Completed but unoccupied',
      select((p) => p.complete && p.facts.occupied === 0),
    )
    add('properties', 'occupied', 'Occupied homes', occupied)
    add('properties', 'partial', 'Partially occupied homes', partial)
    const parts = sum(
        split.map((p) => p.facts),
        'portions',
      ),
      filled = sum(
        split.map((p) => p.facts),
        'occupied',
      )
    add(
      'properties',
      'portions',
      'Portion occupancy',
      select((p) => p.residential && p.facts.portions > 1 && p.facts.occupied != null),
      rate(filled, parts),
      'percent',
      filled + ' of ' + parts + ' individual portions',
    )
    add(
      'properties',
      'commercial',
      'Commercial properties',
      select((p) => p.facts.type === 'Commercial'),
    )
    if (has('14'))
      add(
        'properties',
        'rented',
        'Rented properties',
        select((p) => leases.has(p.id)),
      )
    if (has('09'))
      add(
        'properties',
        'possession',
        'Awaiting possession',
        select((p) => p.facts.awaiting),
      )
    add(
      'development',
      'construction',
      'Property construction',
      complete,
      rate(complete.length, build.length),
      'percent',
      complete.length + ' of ' + build.length + ' buildable properties',
    )
  }
  if (has('28')) {
    const data = (await one(db, 'SELECT categories,version FROM infrastructure_readings WHERE society=$1', [
      slug,
    ])) || { categories: readings(), version: 0 }
    const calc = progress(data.categories)
    add(
      'development',
      'infrastructure',
      'Infrastructure',
      calc.rows,
      calc.value,
      'percent',
      calc.incomplete ? 'Incomplete data · reported weights only' : 'Weighted progress · whole society',
      { warning: calc.incomplete },
    )
    if (has('28', 'Edit'))
      view.infrastructure = { ...data, weights: !!(actor.super && actor.society === slug) }
  }
  const peopleRows = (list, work = false) =>
    list.map((p) => ({
      id: p.id,
      title: p.name,
      sub: [p.login, p.job].filter(Boolean).join(' · '),
      value: p.issued ? p.status : 'Unissued',
      link: (work ? 'employees' : p.kind === 'owner' ? 'owners' : 'households') + '/' + p.id,
    }))
  if (has('02') && ctx.residents) {
    const owners = people.filter((p) => p.kind === 'owner')
    const registered = new Set(
      (
        await rows(
          db,
          'SELECT DISTINCT jsonb_object_keys(shares) AS id FROM access_properties WHERE society=$1 AND retired_at IS NULL',
          slug,
        )
      ).map((p) => p.id),
    )
    add(
      'accounts',
      'owners',
      'Registered property owners',
      peopleRows(owners.filter((p) => registered.has(p.id))),
    )
    add('accounts', 'ownerLogins', 'Active owner accounts', peopleRows(owners.filter(active)))
    add('accounts', 'unissued', 'Owners without logins', peopleRows(owners.filter((p) => !p.issued)))
    add(
      'accounts',
      'family',
      'Family accounts',
      peopleRows(people.filter((p) => p.kind === 'family' && p.issued)),
    )
    add(
      'accounts',
      'renters',
      'Active renter accounts',
      peopleRows(people.filter((p) => p.kind === 'renter' && active(p))),
    )
    if (has('14'))
      add(
        'accounts',
        'leases',
        'Active rental agreements',
        links.map((l) => ({
          title: name(l.person),
          sub: (l.portion || 'Entire property') + ' · From ' + l.starts,
          value: l.state === 'vacated' ? 'Pending closure' : 'Active',
          link: 'properties/' + l.property,
        })),
      )
  }
  if (has('02') && (ctx.residents || staffEnabled)) {
    const suspended = people.filter((p) => p.status === 'suspended')
    add('accounts', 'suspended', 'Suspended accounts', [
      ...(ctx.residents ? peopleRows(suspended.filter((p) => !personnel.includes(p.kind))) : []),
      ...(staffEnabled
        ? peopleRows(
            suspended.filter((p) => personnel.includes(p.kind)),
            true,
          )
        : []),
    ])
  }
  if (staffEnabled) {
    const employees = people.filter((p) => personnel.includes(p.kind) && p.status !== 'ended')
    const work = peopleRows(employees.filter(active), true)
    const officer = await one(
      db,
      'SELECT username FROM administrators WHERE society=$1 AND retired_at IS NULL',
      [slug],
    )
    if (officer) work.unshift({ title: officer.username, sub: 'Society Super Admin', value: 'Active' })
    add('accounts', 'employees', 'Total employees', peopleRows(employees, true))
    add('accounts', 'staff', 'Active work accounts', work)
  }
  const visible = codes.filter((k) => has(k))
  const jobs = await rows(
    db,
    `SELECT w.id,w.membership_id,w.booking_id,w.case_id,w.module,w.title,w.block,w.submitted_at,w.resolved_at,w.resolution,w.assigned_to,w.resolved_staff,w.department_id,w.department,w.routing,w.approval,w.stage,w.escalated,w.snapshots->'complaints'->>'hours' AS hours,p.address
 FROM work_items w LEFT JOIN resident_records r ON r.id=w.request_id LEFT JOIN access_properties p ON p.id=r.property
 WHERE w.society=$1 AND w.module=ANY($2) ORDER BY w.id DESC`,
    slug,
    visible,
  )
  const work = jobs
    .map((j) => {
      const block = j.block || (j.address || j.title).match(/\bBlock\s+([\w-]+)/i)?.[1] || ''
      const due = Date.parse(j.submitted_at) + Number(j.hours || society.rules.complaints.hours) * 3600000
      const late = !j.resolved_at && j.module === '26' && due < Date.now()
      const status = j.resolved_at ? 'Closed' : j.approval ? 'Approval' : j.stage
      return {
        ...j,
        block,
        late,
        due,
        row: {
          id: j.id,
          title: j.title,
          sub: ['#' + j.id, j.address || modules[j.module], multi ? j.department : null]
            .filter(Boolean)
            .join(' · '),
          value: status,
          link: applicationLink(j)?.route || 'work/' + j.id,
          department: multi ? j.department : null,
          location: j.address || (block && view.levels.includes('Block') ? 'Block ' + block : '—'),
          delay: late ? Math.ceil((Date.now() - due) / 3600000) : 0,
        },
      }
    })
    .filter((w) => scoped(w.block))
  const list = (arr) => arr.map((w) => w.row)
  const pending = work.filter((w) => !w.resolved_at)
  const apps = pending.filter(
    (w) => w.approval || ['07', '08', '09', '10', '11', '12', '22', '32', '33'].includes(w.module),
  )
  if (visible.some((m) => m !== '04')) {
    if (
      actor.super ||
      jobs.some((w) => w.approval) ||
      queues.some(([, mods]) => mods.some((m) => has(m)))
    ) {
      add('approvals', 'applications', 'All applications & approvals', list(apps))
      for (const [i, [label, mods]] of queues.entries()) {
        if (mods.length && !mods.some((m) => has(m))) continue
        const items = apps.filter((w) =>
          mods.length ? mods.includes(w.module) : !queues.some(([, ids]) => ids.includes(w.module)),
        )
        add('approvals', 'queue' + i, label, list(items))
      }
    }
    const mine = pending.filter(
      (w) =>
        w.assigned_to === actor.id ||
        org?.teams.some(
          (d) =>
            d.id === w.department_id &&
            d.head === actor.id &&
            d.cover?.started &&
            w.assigned_to === d.cover.id &&
            w.approval,
        ),
    )
    if (!actor.super) {
      add('mine', 'assigned', 'Assigned to me', list(mine))
      add('mine', 'decisions', 'My approvals', list(mine.filter((w) => w.approval)))
      const heads = org?.teams.filter((d) => leading(actor, d) && d.state !== 'Archived') || []
      if (heads.length)
        add(
          'mine',
          'supervised',
          'Teams I lead',
          list(pending.filter((w) => heads.some((d) => d.id === w.department_id))),
        )
    }
    add('workload', 'allWork', 'Open work', list(pending))
    if (has('27')) {
      const orders = pending.filter((w) => w.module === '27')
      add('orders', 'orders', 'Open work orders', list(orders))
      add(
        'orders',
        'freeOrders',
        'Awaiting assignment',
        list(orders.filter((w) => !w.assigned_to && !w.escalated)),
      )
      add('orders', 'startedOrders', 'In progress', list(orders.filter((w) => w.stage === 'In progress')))
    }
    if (multi)
      for (const [d, items] of groups(pending, (w) => w.department))
        add('workload', 'dept' + items[0].department_id, d, list(items))
  }
  const complaints = work.filter((w) => w.module === '26')
  const open = complaints.filter((w) => !w.resolved_at)
  const late = open.filter((w) => w.late).sort((a, b) => a.due - b.due)
  const done = complaints.filter(
    (w) => w.resolved_at && !['Closed on departure', 'Cancelled', 'Suspended'].includes(w.resolution),
  )
  if (has('26')) {
    add(
      'overdue',
      'late',
      'Overdue complaints',
      list(late),
      late.length,
      'count',
      'Past the resolution deadline',
      { preview: list(late.slice(0, 4)) },
    )
    add(
      'complaints',
      'open',
      'Open complaints',
      list(open),
      open.length,
      'count',
      late.length +
        ' overdue · ' +
        open.filter((w) => !w.assigned_to && !w.escalated).length +
        ' unassigned',
    )
    add('complaints', 'received', 'Complaints received', list(complaints))
    add(
      'complaints',
      'unassigned',
      'Unassigned complaints & orders',
      list(pending.filter((w) => ['26', '27'].includes(w.module) && !w.assigned_to && !w.escalated)),
    )
    add('complaints', 'inProgress', 'In progress', list(open.filter((w) => w.stage === 'In progress')))
    add('complaints', 'resolved', 'Resolved complaints', list(done))
    const elapsed = done.reduce(
      (n, w) => n + Math.max(0, Date.parse(w.resolved_at) - Date.parse(w.submitted_at)),
      0,
    )
    add(
      'complaints',
      'time',
      'Average resolution time',
      list(done),
      done.length ? Math.round(elapsed / 360000) / 10 : null,
      'hours',
    )
    for (const [i, [title, a]] of [...groups(complaints, (w) => w.routing.category || 'General')].entries())
      add(
        'complaints',
        'issue' + i,
        title,
        list(a),
        a.length,
        'count',
        'Category' + (a.length > 1 ? ' · Recurring' : ''),
      )
    if (multi)
      for (const [title, a] of groups(complaints, (w) => w.department))
        add('complaints', 'cd' + a[0].department_id, title, list(a), a.length, 'count', 'Department')
  }
  if (org && (has('26') || has('27'))) {
    for (const [id, a] of groups(
      work.filter((w) => w.assigned_to || w.resolved_staff),
      (w) => w.resolved_staff || w.assigned_to,
    )) {
      const active = a.filter(
        (w) => !w.resolved_at && org.counted.includes(w.approval ? 'Approval' : w.stage),
      )
      const closed = a.filter((w) => done.includes(w))
      add(
        'workload',
        'staff' + id,
        name(id) || 'Former employee',
        list(active),
        active.length,
        'count',
        'Active workload',
      )
      if (closed.length)
        add(
          'workload',
          'closed' + id,
          name(id) || 'Former employee',
          list(closed),
          closed.length,
          'count',
          'Complaints resolved',
        )
    }
  }
  const alerts = await rows(
    db,
    `SELECT a.id,a.title,a.message,a.critical,a.work_id FROM dashboard_notices a LEFT JOIN work_items w ON a.work_id=w.id AND a.society=w.society
 WHERE a.society=$1 AND a.closed_at IS NULL AND a.module=ANY($2) AND (cardinality(a.recipients)=0 OR $3=ANY(a.recipients))
 AND (a.work_id IS NULL OR (w.id IS NOT NULL AND w.resolved_at IS NULL)) ORDER BY a.critical DESC,a.created_at DESC`,
    slug,
    visible,
    actor.super ? 'super' : actor.id,
  )
  const notices = alerts.map((a) => ({
    id: a.id,
    title: a.title,
    sub: a.message,
    value: a.critical ? 'Critical' : 'Notice',
    link: a.work_id ? 'work/' + a.work_id : null,
    close: actor.super,
  }))
  critical.push(...notices.filter((n) => n.value === 'Critical'))
  if (org) {
    const orgAlerts = await rows(
      db,
      'SELECT id,message FROM department_notices WHERE society=$1 AND $2=ANY(recipients) AND NOT ($2=ANY(seen))',
      slug,
      actor.super ? 'super' : actor.id,
    )
    notices.push(
      ...orgAlerts.map((n) => ({ title: 'Department notice', sub: n.message, link: 'departments' })),
    )
  }
  if (notices.length || has('38') || org)
    add('alerts', 'alerts', 'Office alerts', notices, notices.length, 'count', 'Current notices', {
      preview: notices.slice(0, 4),
    })
  if (view.canAlert)
    view.audience = people
      .filter((p) => personnel.includes(p.kind) && active(p))
      .map((p) => ({ id: p.id, name: p.name }))
  await financial({ db, slug, view, add, has, props: historyProps, name, org, apps, multi, from, to, q })
  view.blocks = [...blocks].sort()
  const shortlist = [
    'registered',
    'occupancy',
    'outstanding',
    'open',
    'assigned',
    'applications',
    'orders',
    'staff',
    'allWork',
    'alerts',
  ].filter((k) => details.has(k))
  sections.totals = shortlist.slice(0, 4).map((k) => details.get(k).metric)
  view.allowed = Object.keys(widgets).filter((k) => sections[k]?.length)
  if (!actor.super) view.allowed.sort((a, b) => Number(b === 'mine') - Number(a === 'mine'))
  if (q.metric) {
    const found = details.get(q.metric)
    check(found, 'Statistic unavailable. Refresh the dashboard.', 404)
    const text = String(q.search || '')
      .trim()
      .toLowerCase()
    const filtered = found.items.filter(
      (r) => !text || [r.title, r.sub, r.value].join(' ').toLowerCase().includes(text),
    )
    const page = Math.max(0, parseInt(q.page) || 0)
    return {
      title: found.metric.label,
      section: found.section,
      total: filtered.length,
      items: filtered.slice(page * 40, page * 40 + 40),
      version: view.version,
    }
  }
  return view
}

import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows, number, dateOnly, loginId } from '../access/core.mjs'
import { check, line } from '../validation.mjs'
import { can, personnel } from '../access/policy.mjs'
import { rights } from '../operations/shared.mjs'
import { openTeams, setPrimary, storeOrg, today } from '../org/model.mjs'

const CODE = '32'
const APP_STATUS = ['Applied', 'Shortlisted', 'Offered', 'Hired', 'Rejected']
const ATTEND = ['Present', 'Absent', 'Leave', 'Holiday']
const LEAVE_KIND = ['Annual', 'Sick', 'Casual', 'Unpaid']
const DISCIPLINE = ['Warning', 'Reprimand', 'Inquiry']
const PAY_KIND = ['Salary', 'Allowance', 'Deduction']
const REQ_KIND = ['Payslip', 'Advance']
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function guardHr(ctx) {
  deny(ctx.society.modules[CODE] === 'Enabled')
  if (isSelf(ctx)) return
  deny(can(ctx.actor, CODE + ':View'))
}

function isSelf(ctx) {
  if (ctx.surface !== 'staff' || !personnel.includes(ctx.actor.kind)) return false
  if (ctx.actor.kind === 'employee') return true
  return !can(ctx.actor, CODE + ':View')
}

function own(ctx, personId) {
  if (ctx.rights.self) check(personId === ctx.actor.id, 'You can only update your own record.', 403)
}

function whole(v, min, max) {
  if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) v = Number(v.trim())
  return number(v, min, max)
}

function clock(v, label) {
  const s = String(v || '')
  check(/^\d{2}:\d{2}$/.test(s), 'Enter ' + label + ' as HH:MM.')
  return s
}

async function worker(db, slug, id) {
  const p = await one(
    db,
    `SELECT id,full_name,login,kind,status,job FROM access_people WHERE society=$1 AND id=$2 AND kind IN ('employee','administrator')`,
    [slug, key(id)],
  )
  check(p, 'Employee not found.', 404)
  return p
}

async function workspace(ctx) {
  const { db, slug } = ctx
  const departments = ctx.org ? openTeams(ctx.org).map((t) => ({ id: t.id, name: t.name })) : []
  const people = (
    await rows(
      db,
      `SELECT p.id,p.full_name,p.login,p.kind,p.status,p.job,p.end_date::text AS end_date,
     pr.phone,pr.cnic,pr.address,pr.joined_on::text AS joined_on,pr.department
     FROM access_people p
     LEFT JOIN hr_profiles pr ON pr.person=p.id
     WHERE p.society=$1 AND p.kind IN ('employee','administrator') ORDER BY p.full_name`,
      slug,
    )
  ).map((p) => {
    const departmentId = ctx.org?.staff?.[p.id]?.primary
    const team = departments.find((t) => t.id === departmentId)
    return { ...p, department_id: departmentId || null, department: team?.name || p.department }
  })
  const applications = await rows(
    db,
    'SELECT * FROM hr_applications WHERE society=$1 ORDER BY created_at DESC LIMIT 80',
    slug,
  )
  const shifts = await rows(db, 'SELECT * FROM hr_shifts WHERE society=$1 ORDER BY name', slug)
  const assignments = await rows(
    db,
    `SELECT a.*,s.name AS shift_name,p.full_name
     FROM hr_shift_assignments a
     JOIN hr_shifts s ON s.id=a.shift_id
     JOIN access_people p ON p.id=a.person
     WHERE a.society=$1 ORDER BY a.starts DESC LIMIT 250`,
    slug,
  )
  const attendance = await rows(
    db,
    `SELECT a.id,a.society,a.person,a.work_date::text,a.status,a.hours,a.actor,a.marked_at,p.full_name
     FROM hr_attendance a JOIN access_people p ON p.id=a.person
     WHERE a.society=$1 ORDER BY a.work_date DESC LIMIT 250`,
    slug,
  )
  const leave = await rows(
    db,
    `SELECT l.*,p.full_name FROM hr_leave l JOIN access_people p ON p.id=l.person
     WHERE l.society=$1 ORDER BY l.starts DESC LIMIT 250`,
    slug,
  )
  const discipline = await rows(
    db,
    `SELECT d.*,p.full_name FROM hr_discipline d JOIN access_people p ON p.id=d.person
     WHERE d.society=$1 ORDER BY d.occurred_on DESC LIMIT 60`,
    slug,
  )
  const components = await rows(
    db,
    `SELECT c.*,p.full_name FROM hr_pay_components c JOIN access_people p ON p.id=c.person
     WHERE c.society=$1 ORDER BY c.effective_from DESC LIMIT 250`,
    slug,
  )
  const overtime = await rows(
    db,
    `SELECT o.*,p.full_name FROM hr_overtime o JOIN access_people p ON p.id=o.person
     WHERE o.society=$1 ORDER BY o.work_date DESC LIMIT 60`,
    slug,
  )
  const advances = await rows(
    db,
    `SELECT a.*,p.full_name FROM hr_advances a JOIN access_people p ON p.id=a.person
     WHERE a.society=$1 ORDER BY a.granted_on DESC LIMIT 60`,
    slug,
  )
  const payslips = await rows(
    db,
    `SELECT s.id,s.person,s.period_start::text,s.period_end::text,s.gross_pkr,s.deductions_pkr,
     s.overtime_pkr,s.advances_pkr,s.net_pkr,s.lines,p.full_name
     FROM hr_payslips s JOIN access_people p ON p.id=s.person
     WHERE s.society=$1 ORDER BY s.period_end DESC LIMIT 60`,
    slug,
  )
  const settlements = await rows(
    db,
    `SELECT s.*,p.full_name FROM hr_settlements s JOIN access_people p ON p.id=s.person
     WHERE s.society=$1 ORDER BY s.settled_on DESC`,
    slug,
  )
  const requests = await rows(
    db,
    `SELECT r.*,p.full_name FROM hr_requests r JOIN access_people p ON p.id=r.person
     WHERE r.society=$1 ORDER BY r.created_at DESC LIMIT 250`,
    slug,
  )
  const pack = {
    version: ctx.settings.version,
    rights: ctx.rights,
    people,
    applications,
    shifts,
    assignments,
    attendance,
    leave,
    discipline,
    components,
    overtime,
    advances,
    payslips,
    settlements,
    requests,
    departments,
    options: {
      application: APP_STATUS,
      attendance: ATTEND,
      leave: LEAVE_KIND,
      discipline: DISCIPLINE,
      pay: PAY_KIND,
      request: REQ_KIND,
    },
  }
  if (!ctx.rights.self) return pack
  const id = ctx.actor.id
  const mine = (list) => list.filter((row) => row.person === id)
  return {
    ...pack,
    people: people.filter((p) => p.id === id),
    applications: [],
    assignments: mine(assignments),
    attendance: mine(attendance),
    leave: mine(leave),
    discipline: mine(discipline),
    components: mine(components),
    overtime: mine(overtime),
    advances: mine(advances),
    payslips: mine(payslips),
    settlements: mine(settlements),
    requests: mine(requests),
  }
}

async function hireApplicant(ctx, app, b) {
  const { db, slug, actor } = ctx
  check(app && app.status !== 'Hired' && app.status !== 'Rejected', 'This application cannot be hired.', 409)
  const login = loginId(b.login)
  const taken = await one(
    db,
    `SELECT 1 FROM access_people WHERE society=$1 AND lower(login)=lower($2) AND kind IN ('employee','administrator')`,
    [slug, login],
  )
  check(!taken, 'That employee ID is already in use.')
  const hired = await one(
    db,
    `INSERT INTO access_people(society,kind,full_name,login,job) VALUES($1,'employee',$2,$3,$4) RETURNING id`,
    [slug, app.full_name, login, app.position],
  )
  check(ctx.org, 'Set up departments first.', 409)
  const team = setPrimary(ctx.org, hired.id, b.department)
  await storeOrg(db, slug, ctx.org)
  await db.query(
    `INSERT INTO hr_profiles(person,society,joined_on,department) VALUES($1,$2,$3,$4)
     ON CONFLICT (person) DO NOTHING`,
    [hired.id, slug, dateOnly(b.joinedOn), team.name],
  )
  await db.query(
    `UPDATE hr_applications SET status='Hired',hired_person=$3,version=version+1 WHERE id=$1 AND society=$2`,
    [app.id, slug, hired.id],
  )
  return { person: hired.id }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  if (ctx.rights.self) deny(['attend', 'leave', 'request'].includes(b.op))
  if (b.op === 'recruit') {
    deny(ctx.rights.create)
    const status = APP_STATUS.includes(b.status) ? b.status : 'Applied'
    if (b.id) {
      deny(ctx.rights.edit)
      const row = await one(db, 'SELECT * FROM hr_applications WHERE society=$1 AND id=$2 FOR UPDATE', [
        slug,
        key(b.id),
      ])
      check(row && row.version === b.itemVersion, 'Application changed. Refresh.', 409)
      check(row.status !== 'Hired', 'A hired application cannot change status.')
      await db.query(
        `UPDATE hr_applications SET full_name=$3,position=$4,status=$5,note=$6,version=version+1
         WHERE society=$1 AND id=$2`,
        [
          slug,
          row.id,
          line(b.name ?? row.full_name, 'Name', 120),
          line(b.position ?? row.position, 'Position', 80),
          status === 'Hired' ? row.status : status,
          b.note != null ? line(b.note, 'Note', 400) : row.note,
        ],
      )
      if (status === 'Hired') {
        const app = await one(db, 'SELECT * FROM hr_applications WHERE society=$1 AND id=$2', [slug, row.id])
        return hireApplicant(ctx, app, b)
      }
      return
    }
    const created = await one(
      db,
      `INSERT INTO hr_applications(society,full_name,position,status,note,actor)
       VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
      [
        slug,
        line(b.name, 'Name', 120),
        line(b.position, 'Position', 80),
        status === 'Hired' ? 'Applied' : status,
        b.note ? line(b.note, 'Note', 400) : '',
        actor.login,
      ],
    )
    if (status === 'Hired') return hireApplicant(ctx, created, b)
    return
  }
  if (b.op === 'hire') {
    deny(ctx.rights.create)
    const app = await one(db, 'SELECT * FROM hr_applications WHERE society=$1 AND id=$2 FOR UPDATE', [
      slug,
      key(b.id),
    ])
    return hireApplicant(ctx, app, b)
  }
  if (b.op === 'profile') {
    deny(ctx.rights.edit)
    const p = await worker(db, slug, b.person)
    const team = ctx.org && b.department ? setPrimary(ctx.org, p.id, b.department) : null
    if (team) await storeOrg(db, slug, ctx.org)
    await db.query(
      `INSERT INTO hr_profiles(person,society,phone,cnic,address,joined_on,department,emergency)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (person) DO UPDATE SET
         phone=EXCLUDED.phone,cnic=EXCLUDED.cnic,address=EXCLUDED.address,joined_on=EXCLUDED.joined_on,
         department=EXCLUDED.department,emergency=EXCLUDED.emergency,version=hr_profiles.version+1`,
      [
        p.id,
        slug,
        b.phone ? line(b.phone, 'Phone', 35) : null,
        b.cnic ? line(b.cnic, 'CNIC', 20) : null,
        b.address ? line(b.address, 'Address', 180) : null,
        b.joinedOn ? dateOnly(b.joinedOn) : null,
        team ? team.name : b.department ? line(b.department, 'Department', 80) : null,
        b.emergency && typeof b.emergency === 'object' ? b.emergency : {},
      ],
    )
    return
  }
  if (b.op === 'shift') {
    deny(ctx.rights.create)
    const days = (Array.isArray(b.days) ? b.days : String(b.days || '').split(','))
      .map((d) => String(d).trim())
      .filter((d) => WEEK.includes(d))
    check(days.length, 'Choose at least one shift day.')
    await db.query(
      `INSERT INTO hr_shifts(society,name,days,starts,ends) VALUES($1,$2,$3,$4,$5)`,
      [slug, line(b.name, 'Shift name', 80), days, clock(b.starts, 'start time'), clock(b.ends, 'end time')],
    )
    return
  }
  if (b.op === 'assign') {
    deny(ctx.rights.edit)
    const p = await worker(db, slug, b.person)
    const shift = await one(db, 'SELECT id FROM hr_shifts WHERE society=$1 AND id=$2', [slug, key(b.shiftId)])
    check(shift, 'Shift not found.', 404)
    await db.query(
      `INSERT INTO hr_shift_assignments(society,person,shift_id,starts,ends,actor) VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        p.id,
        shift.id,
        dateOnly(b.starts),
        b.ends ? dateOnly(b.ends) : null,
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'attend') {
    deny(ctx.rights.edit)
    const p = await worker(db, slug, b.person)
    own(ctx, p.id)
    const punch = ctx.rights.self
    const status = punch ? 'Present' : b.status
    check(ATTEND.includes(status), 'Choose an attendance status.')
    const day = punch ? today() : dateOnly(b.date)
    await db.query(
      `INSERT INTO hr_attendance(society,person,work_date,status,hours,actor,marked_at)
       VALUES($1,$2,$3,$4,$5,$6,now())
       ON CONFLICT (society,person,work_date) DO UPDATE SET
         status=EXCLUDED.status,hours=EXCLUDED.hours,actor=EXCLUDED.actor,marked_at=EXCLUDED.marked_at`,
      [slug, p.id, day, status, punch ? 0 : whole(b.hours ?? 0, 0, 24), actor.login],
    )
    return
  }
  if (b.op === 'leave') {
    deny(ctx.rights.create)
    const p = await worker(db, slug, b.person)
    own(ctx, p.id)
    check(LEAVE_KIND.includes(b.kind), 'Choose a leave type.')
    const starts = dateOnly(b.starts)
    const ends = dateOnly(b.ends)
    check(ends >= starts, 'End date must follow the start date.')
    await db.query(
      `INSERT INTO hr_leave(society,person,kind,starts,ends,days,note,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        slug,
        p.id,
        b.kind,
        starts,
        ends,
        whole(b.days, 1, 365),
        b.note ? line(b.note, 'Note', 400) : '',
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'leaveDecide') {
    deny(ctx.rights.approve)
    check(['Approved', 'Rejected'].includes(b.status), 'Approve or reject the request.')
    const row = await one(
      db,
      "SELECT * FROM hr_leave WHERE society=$1 AND id=$2 AND status='Requested' FOR UPDATE",
      [slug, key(b.id)],
    )
    check(row, 'Leave request is not pending.', 409)
    await db.query('UPDATE hr_leave SET status=$3,decided_by=$4 WHERE society=$1 AND id=$2', [
      slug,
      row.id,
      b.status,
      actor.login,
    ])
    return
  }
  if (b.op === 'request') {
    deny(ctx.rights.create)
    const p = await worker(db, slug, b.person)
    own(ctx, p.id)
    check(REQ_KIND.includes(b.kind), 'Choose a request type.')
    const amount = b.kind === 'Advance' ? whole(b.amount, 1, 999999999) : b.amount ? whole(b.amount, 0, 999999999) : null
    await db.query(
      `INSERT INTO hr_requests(society,person,kind,amount_pkr,note,actor) VALUES($1,$2,$3,$4,$5,$6)`,
      [slug, p.id, b.kind, amount, b.note ? line(b.note, 'Note', 400) : '', actor.login],
    )
    return
  }
  if (b.op === 'requestDecide') {
    deny(ctx.rights.approve)
    check(['Approved', 'Rejected'].includes(b.status), 'Approve or reject the request.')
    const row = await one(
      db,
      "SELECT * FROM hr_requests WHERE society=$1 AND id=$2 AND status='Requested' FOR UPDATE",
      [slug, key(b.id)],
    )
    check(row, 'Request is not pending.', 409)
    await db.query('UPDATE hr_requests SET status=$3,decided_by=$4 WHERE society=$1 AND id=$2', [
      slug,
      row.id,
      b.status,
      actor.login,
    ])
    return
  }
  if (b.op === 'discipline') {
    deny(ctx.rights.create)
    const p = await worker(db, slug, b.person)
    check(DISCIPLINE.includes(b.kind), 'Choose a disciplinary type.')
    await db.query(
      `INSERT INTO hr_discipline(society,person,occurred_on,kind,note,actor) VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        p.id,
        dateOnly(b.date),
        b.kind,
        line(b.note, 'Note', 500),
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'component') {
    deny(ctx.rights.create)
    const p = await worker(db, slug, b.person)
    check(PAY_KIND.includes(b.kind), 'Choose Salary, Allowance or Deduction.')
    await db.query(
      `INSERT INTO hr_pay_components(society,person,kind,name,amount_pkr,effective_from,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        slug,
        p.id,
        b.kind,
        line(b.name, 'Name', 80),
        whole(b.amount, 0, 999999999),
        dateOnly(b.effectiveFrom),
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'overtime') {
    deny(ctx.rights.edit)
    const p = await worker(db, slug, b.person)
    await db.query(
      `INSERT INTO hr_overtime(society,person,work_date,hours,amount_pkr,actor)
       VALUES($1,$2,$3,$4,$5,$6)
       ON CONFLICT (society,person,work_date) DO UPDATE SET hours=EXCLUDED.hours,amount_pkr=EXCLUDED.amount_pkr,actor=EXCLUDED.actor`,
      [
        slug,
        p.id,
        dateOnly(b.date),
        whole(b.hours, 1, 24),
        whole(b.amount, 0, 999999999),
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'advance') {
    deny(ctx.rights.create)
    const p = await worker(db, slug, b.person)
    await db.query(
      `INSERT INTO hr_advances(society,person,amount_pkr,granted_on,note,actor) VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        p.id,
        whole(b.amount, 1, 999999999),
        dateOnly(b.date),
        b.note ? line(b.note, 'Note', 400) : '',
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'payslip') {
    deny(ctx.rights.create)
    const p = await worker(db, slug, b.person)
    const starts = dateOnly(b.starts)
    const ends = dateOnly(b.ends)
    check(ends >= starts, 'Period end must follow the start date.')
    const dup = await one(
      db,
      'SELECT 1 FROM hr_payslips WHERE society=$1 AND person=$2 AND period_start=$3 AND period_end=$4',
      [slug, p.id, starts, ends],
    )
    check(!dup, 'A payslip already exists for this period.', 409)
    const parts = await rows(
      db,
      `SELECT kind,name,amount_pkr FROM hr_pay_components
       WHERE society=$1 AND person=$2 AND effective_from<=$3 ORDER BY kind,name`,
      slug,
      p.id,
      ends,
    )
    const ot = await rows(
      db,
      `SELECT amount_pkr FROM hr_overtime WHERE society=$1 AND person=$2 AND work_date BETWEEN $3 AND $4`,
      slug,
      p.id,
      starts,
      ends,
    )
    const salary = parts.filter((x) => x.kind !== 'Deduction').reduce((s, x) => s + x.amount_pkr, 0)
    const deductions = parts.filter((x) => x.kind === 'Deduction').reduce((s, x) => s + x.amount_pkr, 0)
    const overtime = ot.reduce((s, x) => s + x.amount_pkr, 0)
    const open = await rows(
      db,
      `SELECT id,amount_pkr,recovered_pkr FROM hr_advances
       WHERE society=$1 AND person=$2 AND recovered_pkr<amount_pkr ORDER BY granted_on FOR UPDATE`,
      slug,
      p.id,
    )
    let recover = whole(b.recover ?? 0, 0, 999999999)
    let recovered = 0
    for (const a of open) {
      if (!recover) break
      const room = a.amount_pkr - a.recovered_pkr
      const take = Math.min(room, recover)
      await db.query('UPDATE hr_advances SET recovered_pkr=recovered_pkr+$2 WHERE id=$1', [a.id, take])
      recover -= take
      recovered += take
    }
    const net = salary + overtime - deductions - recovered
    check(net >= 0, 'Net pay cannot be negative. Reduce deductions or advance recovery.')
    const lines = [
      ...parts.map((x) => ({ kind: x.kind, name: x.name, amount: x.amount_pkr })),
      ...(overtime ? [{ kind: 'Overtime', name: 'Overtime', amount: overtime }] : []),
      ...(recovered ? [{ kind: 'Advance', name: 'Advance recovery', amount: recovered }] : []),
    ]
    const slip = await one(
      db,
      `INSERT INTO hr_payslips(society,person,period_start,period_end,gross_pkr,deductions_pkr,overtime_pkr,advances_pkr,net_pkr,lines,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [
        slug,
        p.id,
        starts,
        ends,
        salary,
        deductions,
        overtime,
        recovered,
        net,
        JSON.stringify(lines),
        actor.login,
      ],
    )
    return { id: slip.id, net }
  }
  if (b.op === 'settle') {
    deny(ctx.rights.approve)
    const p = await worker(db, slug, b.person)
    const existing = await one(db, 'SELECT 1 FROM hr_settlements WHERE society=$1 AND person=$2', [
      slug,
      p.id,
    ])
    check(!existing, 'A final settlement is already recorded.', 409)
    await db.query(
      `INSERT INTO hr_settlements(society,person,settled_on,amount_pkr,note,actor) VALUES($1,$2,$3,$4,$5,$6)`,
      [
        slug,
        p.id,
        dateOnly(b.date),
        whole(b.amount, 0, 999999999),
        b.note ? line(b.note, 'Note', 400) : '',
        actor.login,
      ],
    )
    return
  }
  if (b.op === 'remove') {
    deny(ctx.rights.delete)
    const tables = {
      application: 'hr_applications',
      shift: 'hr_shifts',
      assignment: 'hr_shift_assignments',
      attendance: 'hr_attendance',
      leave: 'hr_leave',
      discipline: 'hr_discipline',
      component: 'hr_pay_components',
      overtime: 'hr_overtime',
      advance: 'hr_advances',
      payslip: 'hr_payslips',
      settlement: 'hr_settlements',
      request: 'hr_requests',
    }
    const table = tables[b.kind]
    check(table, 'Unknown record type.', 400)
    if (b.kind === 'shift') {
      await db.query('DELETE FROM hr_shift_assignments WHERE society=$1 AND shift_id=$2', [slug, key(b.id)])
    }
    const n = await db.query(`DELETE FROM ${table} WHERE society=$1 AND id=$2`, [slug, key(b.id)])
    check(n.rowCount, 'Record not found.', 404)
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function hr(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const ctx = await context(db, slug, surface, token, !!b)
    guardHr(ctx)
    ctx.rights = isSelf(ctx)
      ? { view: true, create: true, edit: true, delete: false, approve: false, self: true }
      : { ...rights(ctx, CODE), self: false }
    if (!b) return workspace(ctx)
    check(ctx.settings.version === b.version, 'Records changed. Refresh and try again.', 409)
    const result = await mutate(ctx, b)
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    await db.query('UPDATE societies SET revision=revision+1 WHERE slug=$1', [slug])
    return { ...(await workspace(ctx)), ...result }
  })
}
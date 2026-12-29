import { check, line } from '../validation.mjs'
import { deny, dateOnly } from '../access/core.mjs'
import { review, updateCase } from '../cases/core.mjs'
const clean = (value, label) => line(value, label, 25).toUpperCase().replace(/[ -]/g, '')
async function available(ctx, key, value) {
  const existing = await ctx.model.service_cases.findFirst({
    where: {
      society: ctx.slug,
      module: ctx.code,
      status: { in: ['Pending', 'Active'] },
      data: { path: [key], equals: value },
      OR: [{ expires: null }, { expires: { gte: new Date(ctx.day) } }],
    },
  })
  check(!existing, 'This ' + key + ' is already registered.', 409)
}
export async function apply(ctx, p, submit, b) {
  const { code, society, day } = ctx
  const flags = society.features[code]
  if (code === '15') {
    const plate = clean(b.plate, 'Registration')
    check(/^[A-Z0-9]{3,20}$/.test(plate), 'Check the registration number.')
    await available(ctx, 'plate', plate)
    const bay = b.bay ? clean(b.bay, 'Parking bay') : null
    if (bay) {
      deny(flags.parking)
      check(/^[A-Z0-9]{1,20}$/.test(bay), 'Check the parking bay.')
      await available(ctx, 'bay', bay)
    }
    return submit(plate + ' · ' + p.address, {
      plate,
      bay,
      vehicle: line(b.vehicle, 'Make and model', 60),
      colour: line(b.colour, 'Colour', 30),
    })
  }
  if (code === '16') {
    const name = line(b.name, 'Worker name', 80),
      role = line(b.role, 'Job', 45),
      ends = dateOnly(b.ends)
    check(ends >= day, 'Choose a future expiry.')
    const badge = clean(b.badge, 'Worker ID')
    check(/^[A-Z0-9]{3,20}$/.test(badge), 'Enter a valid worker ID.')
    await available(ctx, 'badge', badge)
    return submit(name + ' · ' + role, {
      name,
      role,
      badge,
      ends,
      shift: line(b.shift, 'Shift', 60),
      police: !!flags.police,
    })
  }
  if (code === '17') {
    const name = line(b.name, 'Visitor', 80),
      starts = dateOnly(b.starts),
      ends = dateOnly(b.ends)
    check(starts >= day && ends >= starts, 'Select valid visit dates.')
    const recurring = b.recurring === 'on'
    if (recurring) deny(flags.recurring)
    return submit(name + ' · ' + p.address, {
      name,
      starts,
      ends,
      recurring,
      purpose: line(b.purpose, 'Purpose', 120),
    })
  }
  check(false)
}
export async function eligible(ctx, p, person) {
  check(ctx.find(person).status === 'active', 'The sponsor is no longer active.', 409)
  if (person === p.holder) return
  const link = await ctx.model.access_links.findFirst({
    where: { society: ctx.slug, property: p.id, person, state: 'active' },
  })
  check(
    link &&
      (!link.starts || link.starts <= new Date(ctx.day)) &&
      (!link.ends || link.ends >= new Date(ctx.day)),
    'Active occupancy is required.',
    409,
  )
}
export async function manage(ctx, item, b) {
  const { code, rights, model, slug: society, day } = ctx
  const { id, data, status, property, applicant: person, title } = item
  const save = async (patch, event) => {
    await updateCase(ctx, item, patch, event)
    return { id }
  }
  const record = { society, id }
  if (b.op === 'revoke' && status === 'Active') {
    deny(rights.edit)
    await model.resident_records.updateMany({ where: record, data: { status: 'Revoked' } })
    return save({ status: 'Revoked', revoked: true }, 'Revoked · ' + line(b.note, 'Reason', 200))
  }
  if (code === '17' && b.op === 'exit' && status === 'Inside') {
    deny(rights.edit)
    const repeat = data.recurring && ctx.society.features[code].recurring && day <= data.ends
    if (!repeat) await model.resident_records.updateMany({ where: record, data: { status: 'Completed' } })
    return save({ status: repeat ? 'Active' : 'Departed' }, 'Exit · ' + line(b.gate, 'Gate', 60))
  }
  const p = ctx.properties.find((x) => x.id === property)
  check(p && !p.inheritance, 'This property is unavailable.', 409)
  await eligible(ctx, p, person)
  const flags = ctx.society.features[code]
  if (code === '17' && b.op === 'enter') {
    deny(rights.edit)
    check(
      status === 'Active' && day >= data.starts && day <= data.ends,
      'No valid invitation for today.',
      409,
    )
    const pass = await model.resident_records.findFirst({ where: { ...record, status: 'Confirmed' } })
    check(pass, 'Access is no longer valid.', 409)
    return save({ status: 'Inside' }, 'Entry · ' + line(b.gate, 'Gate', 60))
  }
  check(b.op === 'approve' && status === 'Pending', 'This pass is unavailable.', 409)
  if (data.ends) check(data.ends >= day, 'This pass has expired.', 409)
  if (code === '16' && (flags.police || data.police)) {
    check(
      item.documents.some((d) => d.label === 'Police verification'),
      'Attach the police verification document.',
    )
    check(b.verified === true, 'Confirm police verification before approval.')
  }
  if (data.bay) deny(flags.parking)
  if (!(await review(ctx, item, true))) return { intermediate: true, id }
  const kind = { 15: 'Vehicle', 16: 'Domestic staff', 17: 'Invitation' }[code]
  await model.resident_records.create({
    data: { ...record, property, person, kind, title, status: 'Confirmed' },
  })
  return save(
    { status: 'Active', issued: day, expires: data.ends, close: true },
    kind +
      ' approved' +
      (code === '16' && (flags.police || data.police) ? ' · Police verification checked' : ''),
  )
}

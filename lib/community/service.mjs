import * as passes from './passes.mjs'
import { directory, change, contact } from './directory.mjs'
import { createCase, review, updateCase } from '../cases/core.mjs'
import { check, line } from '../validation.mjs'
import { deny, key } from '../access/core.mjs'

export async function listing(ctx) {
  if (ctx.code === '19')
    return {
      code: '19',
      rows: (ctx.config.entries || [])
        .filter((e) => !ctx.resident || e.published)
        .sort((a, b) => a.name.localeCompare(b.name)),
      remove: ctx.allowed('19', 'Delete'),
    }
  if (['13', '14'].includes(ctx.code)) return { code: ctx.code, rows: await directory(ctx) }
  return {
    code: ctx.code,
    features: ctx.society.features[ctx.code] || {},
    rights: { ...ctx.rights, configure: false },
  }
}
const validProperty = (ctx, id) => {
  const p = ctx.properties.find((p) => p.id === key(id))
  check(p && !p.inheritance, 'Select an available property.')
  return p
}
export async function command(ctx, b) {
  if (ctx.code === '19') return contact(ctx, b)
  if (['13', '14'].includes(ctx.code)) return change(ctx, b)
  const { code, day, actor, resident, rights, items } = ctx
  if (b.op === 'apply') {
    const p = validProperty(ctx, b.property)
    const applicant = resident ? actor.id : p.holder
    const submit = async (title, data, status = 'Pending') => {
      const item = await createCase(ctx, { property: p.id, applicant, title, data, status }, b.documents)
      return { id: item.id }
    }
    if (['15', '16', '17'].includes(code)) {
      await passes.eligible(ctx, p, applicant)
      return passes.apply(ctx, p, submit, b)
    }
    if (code === '18') {
      check(['Routine', 'Urgent', 'Critical'].includes(b.priority), 'Choose a priority.')
      const category = line(b.category, 'Incident category', 50)
      return submit(b.priority + ' · ' + category, {
        priority: b.priority,
        category,
        location: line(b.location, 'Location', 100),
        description: line(b.description, 'Description', 450),
        internal: !resident,
      })
    }
    if (code === '12') {
      check(['New build', 'Alteration', 'Extension'].includes(b.kind), 'Choose a construction type.')
      check(Number.isInteger(b.floors) && b.floors > 0 && b.floors <= 150, 'Enter a valid floor count.')
      check(Number.isFinite(b.area) && b.area > 0 && b.area <= 1e8, 'Enter covered area in square feet.')
      check(
        b.documents?.some((d) => d.label === 'Building plan'),
        'Attach the building plan.',
      )
      check(!items.some((i) => i.property === p.id && !i.closed_at), 'An application is already open.', 409)
      return submit(b.kind + ' · ' + p.address, {
        kind: b.kind,
        floors: b.floors,
        area: b.area,
        architect: line(b.architect, 'Architect'),
        inspections: [],
      })
    }
    check(false)
  }
  deny(!resident)
  const item = ctx.get(b.id),
    { data, status } = item
  const note = () => line(b.note, 'Note', 250)
  const save = async (patch, event) => {
    await updateCase(ctx, item, patch, event)
    return { id: item.id }
  }
  if (code === '18') {
    if (status === 'Pending' && b.op === 'respond') {
      if (!(await review(ctx, item, true))) return { intermediate: true, id: item.id }
      return save(
        { status: 'Responding', data: { ...data, responder: line(b.responder, 'Responder', 80) } },
        'Response assigned · ' + note(),
      )
    }
    if (status === 'Responding') {
      if (b.op === 'resolve') {
        deny(rights.approve)
        return save({ status: 'Resolved', close: true }, 'Resolved · ' + note())
      }
      if (b.op === 'progress') {
        deny(rights.edit)
        return save({}, 'Progress · ' + note())
      }
    }
  }
  if (b.op === 'reject' && status === 'Pending') {
    await review(ctx, item, false, note())
    return save({ status: 'Rejected', close: true }, 'Rejected · ' + note())
  }
  if (['15', '16', '17'].includes(code)) return passes.manage(ctx, item, b)
  if (code === '12' && b.op === 'approve' && status === 'Pending') {
    const p = validProperty(ctx, item.property)
    check(p.holder === item.applicant, 'Ownership changed. Review the application again.', 409)
    if (!(await review(ctx, item, true))) return { intermediate: true, id: item.id }
    return save(
      {
        status: 'Permitted',
        letter: {
          title: 'Building permit',
          body: 'Approved scope of construction',
          lines: [
            ['Property', p.address],
            ['Scope', data.kind],
            ['Floors', String(data.floors)],
            ['Covered area', data.area + ' sq ft'],
            ['Architect', data.architect],
          ],
        },
      },
      'Building permit issued',
    )
  }
  if (code === '12' && ['Permitted', 'Stopped', 'Inspected'].includes(status)) {
    const p = validProperty(ctx, item.property)
    check(p.holder === item.applicant, 'Property ownership changed.', 409)
    if (b.op === 'complete' && status === 'Inspected') {
      deny(rights.approve)
      return save({ status: 'Completed', close: true }, 'Completion accepted · ' + note())
    }
    deny(rights.edit)
    check(['pass', 'stop'].includes(b.op))
    const result = b.op === 'pass' ? 'Inspected' : 'Stopped'
    return save(
      {
        status: result,
        data: { ...data, inspections: [...data.inspections, { day, result, note: note() }] },
      },
      result + ' · ' + note(),
    )
  }
  check(false, 'This action is unavailable.', 409)
}

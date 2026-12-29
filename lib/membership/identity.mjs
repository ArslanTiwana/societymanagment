import { check, line } from '../validation.mjs'
import { emailId } from '../access/core.mjs'
import { one } from '../data.mjs'

export function document(idType, source, entity = false) {
  const raw = line(source, entity ? 'Registration number' : 'Identity number', 64).toUpperCase()
  const compact = raw.replace(/[ -]/g, '')
  if (entity) {
    check(
      idType === 'Registration' && /^[A-Z0-9 ./-]{3,48}$/.test(raw),
      'Enter a valid organization registration number.',
    )
    const identity = compact.replace(/[./]/g, '')
    check(identity.length >= 3, 'Enter at least three letters or digits for registration.')
    return { idType, identity }
  }
  check(['CNIC', 'NICOP', 'Passport'].includes(idType), 'Choose CNIC, NICOP or passport.')
  if (idType === 'Passport')
    check(/^[A-Z0-9]{5,24}$/.test(compact), 'Enter 5–24 letters or digits for a passport.')
  else check(/^\d{13}$/.test(compact), 'A CNIC or NICOP must contain 13 digits.')
  return { idType, identity: compact }
}
export const family = (type) => (type === 'NICOP' ? 'CNIC' : type)
export const identifier = ({ idType, identity }) => family(idType) + ':' + identity
export const mask = (identity) =>
  identity ? '•••• ' + identity.slice(-Math.min(4, identity.length - 1)) : ''
export async function match(ctx, d, exclude = null) {
  return one(
    ctx.db,
    `SELECT m.id,m.name,p.login,m.status FROM memberships m LEFT JOIN access_people p
 ON p.society=m.society AND p.id=m.owner_id
 WHERE m.society=$1 AND (CASE WHEN m.id_type='NICOP' THEN 'CNIC' ELSE m.id_type END)=$2
 AND m.identity=$3 AND m.id IS DISTINCT FROM $4::uuid`,
    [ctx.slug, family(d.idType), d.identity, exclude],
  )
}
export function contacts(input, reps = false) {
  check(
    Array.isArray(input) && input.length <= 20 && (!reps || input.length),
    'Enter up to 20 contacts. An organization needs at least one representative.',
  )
  const seen = new Set()
  return input.map((person) => {
    const name = line(person?.name, 'Name', 100)
    const id =
      reps || person.identity ? document(person.idType, person.identity) : { idType: null, identity: null }
    if (id.identity) {
      check(!seen.has(identifier(id)), 'Each contact must have a different identity.')
      seen.add(identifier(id))
    }
    return {
      name,
      ...id,
      ...(reps
        ? { role: line(person.role, 'Role', 80) }
        : { relation: line(person.relation, 'Relationship', 80) }),
    }
  })
}
export function application(b, existing) {
  check(['Individual', 'Company', 'Organization'].includes(b.type), 'Choose a member type.')
  const approved = existing?.status === 'Approved'
  if (approved) check(b.type === existing.type, 'An approved member cannot change type.')
  const entity = b.type !== 'Individual'
  const id = document(b.idType, b.identity, entity)
  const email = approved ? null : b.email ? emailId(b.email) : null
  const name = line(b.name, 'Name', 100)
  const phone = b.phone ? line(b.phone, 'Contact number', 30) : ''
  check(!phone || (/^[0-9+() .-]+$/.test(phone) && /\d/.test(phone)), 'Enter a valid contact number.')
  check(entity || !b.representatives?.length, 'Individuals cannot have company representatives.')
  const representatives = entity ? contacts(b.representatives, true) : []
  return { name, type: b.type, email, phone, ...id, representatives }
}

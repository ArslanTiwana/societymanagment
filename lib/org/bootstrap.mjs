import { randomUUID } from 'node:crypto'
import { rows, directory } from '../access/core.mjs'
import { active } from '../access/policy.mjs'
import { fresh, setup, assignment, workPeople } from './model.mjs'
import { sync } from './sync.mjs'

export async function bootstrap(db) {
  const societies = await rows(
    db,
    'SELECT slug,modules FROM societies WHERE slug NOT IN (SELECT society FROM organizations)',
  )
  for (const s of societies) {
    const o = fresh()
    if (s.slug === 'foechs') {
      setup(o, {
        'General Administration': ['Reception', 'Correspondence'],
        'Membership & Transfers': ['Membership', 'Verification'],
        'Engineering & Development': ['Civil Works', 'Electrical Works'],
        Maintenance: ['Repairs', 'Plumbing'],
        Security: ['Gate Operations', 'Patrolling'],
        'Resident Services': ['Complaints', 'Facilitation'],
        'Water Supply': ['Tube Wells', 'Tankers'],
        'Accounts & Finance': ['Collections', 'Payments'],
      })
      const staff = workPeople(await directory(db, s.slug))
      const employee = (id) => staff.find((p) => p.login === id)
      const lead = employee('EMP-001'),
        tech = employee('EMP-002'),
        guard = employee('EMP-003')
      const [general, registry, engineering, maintenance, security, resident, water] = o.teams
      if (active(lead)) {
        general.head = registry.head = engineering.head = lead.id
        o.staff[lead.id] = {
          ...assignment(general.id),
          additional: [registry.id, engineering.id, resident.id],
          limit: 50000,
          units: [registry.units[1].id, resident.units[0].id],
        }
      }
      if (active(tech)) {
        maintenance.units[0].supervisor = tech.id
        engineering.units[1].supervisor = tech.id
        o.staff[tech.id] = {
          ...assignment(maintenance.id),
          additional: [engineering.id, water.id],
          units: [...maintenance.units.map((u) => u.id), engineering.units[1].id, water.units[0].id],
          availability: 'On duty',
        }
      }
      if (guard) o.staff[guard.id] = { ...assignment(security.id), units: [security.units[0].id] }
      maintenance.method = 'Lowest workload'
      water.method = 'Round-robin'
      resident.method = 'Self-assignment'
      function rule(module, name, d, n, keyword = '', steps = []) {
        o.routes.push({
          id: randomUUID(),
          module,
          name,
          department: d.id,
          unit: d.units[n]?.id || null,
          keyword,
          steps,
        })
      }
      rule('09', 'Possession & demarcation', engineering, 0)
      rule('09', 'Technical review', engineering, 0, 'technical review', ['Supervisor', 'HOD'])
      rule('11', 'Certificate review', registry, 1, '', ['HOD'])
      rule('15', 'Vehicle permits', security, 0)
      rule('26', 'Electrical repairs', engineering, 1, 'streetlight')
      rule('26', 'Water pressure', water, 0, 'water')
      rule('26', 'General complaints', resident, 0)
      rule('26', 'Maintenance', maintenance, 0, 'maintenance')
      rule('27', 'Field repairs', maintenance, 0)
      rule('39', 'Plumbing visit', maintenance, 1, 'plumb')
      rule('39', 'Facility reservations', resident, 1)
    }
    await sync(db, s, o, true)
  }
}

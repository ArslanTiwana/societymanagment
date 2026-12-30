import { one } from '../data.mjs'
import { today } from '../org/model.mjs'
import { check } from '../validation.mjs'
import { matchesCriteria, periodKey, resolveException, resolvePayer } from './match.mjs'

async function rateRows(db, slug, asOf, utilityOnly) {
  const { rows } = await db.query(
    `SELECT * FROM billing_rates WHERE society=$1 AND archived_at IS NULL
     AND effective_from<=$2 AND (effective_to IS NULL OR effective_to>=$2)
     ORDER BY name`,
    [slug, asOf],
  )
  return rows.filter((r) => (utilityOnly ? r.utility : !r.utility))
}

export async function generateBills(db, ctx, { period, utilityOnly = false, rateId = null }) {
  const { slug, actor } = ctx
  const asOf = period || today()
  const month = asOf.slice(0, 7) + '-01'
  const rates = (await rateRows(db, slug, asOf, utilityOnly)).filter((r) => !rateId || r.id === rateId)
  check(rates.length, 'No active rates match this run.', 409)
  const properties = (
    await db.query(
      `SELECT id, holder, registry_class, facts, location FROM access_properties
     WHERE society=$1 AND retired_at IS NULL`,
      [slug],
    )
  ).rows
  const exceptions = (await db.query('SELECT * FROM billing_exceptions WHERE society=$1', [slug])).rows
  const links = (
    await db.query(
      `SELECT property, person, portion, state FROM access_links WHERE society=$1 AND state='active'`,
      [slug],
    )
  ).rows
  const byProperty = new Map()
  for (const l of links) {
    if (!byProperty.has(l.property)) byProperty.set(l.property, [])
    byProperty.get(l.property).push(l)
  }
  const run = await one(
    db,
    `INSERT INTO billing_runs(society,period,utility_only,actor) VALUES($1,$2,$3,$4) RETURNING id`,
    [slug, month, utilityOnly, actor.login],
  )
  let created = 0
  for (const property of properties) {
    for (const rate of rates) {
      if (!matchesCriteria(property, ctx.society.rules, rate, asOf)) continue
      const ex = resolveException(exceptions, property.id, rate.id, asOf)
      if (ex?.kind === 'Waive') continue
      const key = periodKey(rate, month, property.id)
      const exists = await one(
        db,
        `SELECT 1 FROM billing_issued WHERE society=$1 AND property=$2 AND rate=$3 AND period_key=$4`,
        [slug, property.id, rate.id, key],
      )
      if (exists) continue
      let amount = rate.amount
      let payer = property.holder
      let portion = null
      if (ex?.kind === 'CustomAmount') amount = ex.value.amount
      if (ex?.kind === 'FixedPayer') payer = ex.value.payer
      const criteria = rate.criteria || {}
      if (criteria.payer === 'renter' && criteria.portion) {
        const r = resolvePayer(property, property.holder, byProperty.get(property.id) || [], criteria, criteria.portion)
        if (r.payer) {
          payer = r.payer
          portion = r.portion
        }
      } else if (rate.utility && criteria.renterOnOccupiedPortion) {
        const occ = property.facts?.occupied
        if (occ >= 1) {
          const link = (byProperty.get(property.id) || []).find((l) => l.portion)
          if (link) {
            payer = link.person
            portion = link.portion
          }
        }
      }
      const bill = await one(
        db,
        `INSERT INTO resident_records(society,property,person,kind,title,principal,penalty,waived_penalty,charge,payer,portion,due_at,issued_on)
         VALUES($1,$2,$3,'Bill',$4,$5,0,0,$5,$6,$7,($8::date+$9::int * interval '1 day' + time '23:59:59') AT TIME ZONE 'Asia/Karachi',$8)
         RETURNING id`,
        [
          slug,
          property.id,
          property.holder,
          rate.name + ' · ' + month.slice(0, 7),
          amount,
          payer,
          portion,
          asOf,
          rate.due_days,
        ],
      )
      await db.query(
        `INSERT INTO billing_issued(society,property,bill,rate,period_key,rate_snapshot,run_id)
         VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [slug, property.id, bill.id, rate.id, key, JSON.stringify(rate), run.id],
      )
      created++
    }
  }
  return { runId: run.id, created }
}

export async function applyLatePenalties(db, ctx, asOf = today()) {
  const { slug } = ctx
  const settings = await one(db, 'SELECT * FROM billing_settings WHERE society=$1', [slug])
  if (!settings || settings.late_kind === 'None' || settings.late_amount <= 0) return { updated: 0 }
  const { rows } = await db.query(
    `SELECT id, principal, penalty, due_at FROM resident_records
     WHERE society=$1 AND kind='Bill' AND paid<charge
     AND (due_at AT TIME ZONE 'Asia/Karachi')::date + $2::int < $3::date`,
    [slug, settings.grace_days, asOf],
  )
  let updated = 0
  for (const bill of rows) {
    const already = bill.penalty >= settings.late_amount
    if (already) continue
    const penalty = settings.late_amount
    await db.query(
      `UPDATE resident_records SET penalty=$2, charge=principal+$2-waived_penalty WHERE id=$1 AND society=$3`,
      [bill.id, penalty, slug],
    )
    updated++
  }
  return { updated }
}
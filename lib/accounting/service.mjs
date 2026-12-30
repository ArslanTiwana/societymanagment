import { transaction, one } from '../data.mjs'
import { context, finishDepartures, deny, key, rows, number, dateOnly } from '../access/core.mjs'
import { can } from '../access/policy.mjs'
import { check, line } from '../validation.mjs'
import { today } from '../org/model.mjs'
import { ensureChart } from './seed.mjs'

function rights(ctx) {
  const { actor, society } = ctx
  const on24 = society.modules['24'] === 'Enabled' && can(actor, '24:View')
  const on25 = society.modules['25'] === 'Enabled' && can(actor, '25:View')
  deny(on24 || on25)
  return {
    ledger: on24,
    post: on24 && can(actor, '24:Create'),
    fiscal: on24 && can(actor, '24:Edit'),
    close: on24 && can(actor, '24:Approve'),
    budget: on25 && can(actor, '25:Create'),
    reconcile: on24 && can(actor, '24:Edit'),
  }
}

async function workspace(ctx) {
  const { db, slug } = ctx
  await ensureChart(db, slug)
  const accounts = await rows(
    db,
    'SELECT id,code,name,kind,active FROM ledger_accounts WHERE society=$1 ORDER BY code',
    slug,
  )
  const years = await rows(
    db,
    `SELECT id,label,starts_on::text AS starts_on,ends_on::text AS ends_on,closed_at FROM fiscal_years WHERE society=$1 ORDER BY starts_on DESC`,
    slug,
  )
  const vouchers = ctx.rights.ledger
    ? await rows(
        db,
        `SELECT id,number,voucher_date::text AS voucher_date,narration,status,version FROM vouchers WHERE society=$1 ORDER BY voucher_date DESC LIMIT 100`,
        slug,
      )
    : []
  const budgets = ctx.rights.budget
    ? await rows(
        db,
        `SELECT b.id,b.name,b.project,b.fiscal_year,f.label AS year_label,
       (SELECT amount FROM budget_revisions r WHERE r.budget=b.id ORDER BY effective_on DESC LIMIT 1) AS amount,
       (SELECT COALESCE(SUM(vl.debit),0)::int FROM voucher_lines vl
         JOIN vouchers v ON v.id=vl.voucher JOIN ledger_accounts a ON a.id=vl.account
         WHERE v.society=$1 AND v.status='Posted' AND v.fiscal_year=b.fiscal_year AND a.kind='Expense'
         AND (b.department IS NULL OR vl.department=b.department)
         AND (b.project IS NULL OR vl.project=b.project)) AS spent
       FROM budgets b JOIN fiscal_years f ON f.id=b.fiscal_year WHERE b.society=$1 ORDER BY b.name`,
        slug,
      )
    : []
  return { version: ctx.settings.version, rights: rights(ctx), accounts, years, vouchers, budgets }
}

async function mutate(ctx, b) {
  const { db, slug, actor } = ctx
  const r = rights(ctx)
  check(b.version === ctx.settings.version, 'Records changed. Refresh before submitting again.', 409)
  if (b.op === 'fiscalYear') {
    deny(r.fiscal)
    const starts = dateOnly(b.startsOn)
    const ends = dateOnly(b.endsOn)
    check(ends > starts, 'End date must follow the start date.')
    await db.query(
      `INSERT INTO fiscal_years(society,label,starts_on,ends_on) VALUES($1,$2,$3,$4)`,
      [slug, line(b.label, 'Year label'), starts, ends],
    )
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'closeYear') {
    deny(r.close)
    const year = await one(
      db,
      `UPDATE fiscal_years SET closed_at=now() WHERE society=$1 AND id=$2 AND closed_at IS NULL RETURNING id`,
      [slug, key(b.id)],
    )
    check(year, 'Year already closed.', 409)
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'voucher') {
    deny(r.post)
    const date = dateOnly(b.date)
    check(date <= today(), 'Voucher date cannot be in the future.')
    const lines = b.lines
    check(Array.isArray(lines) && lines.length >= 2, 'Enter at least two lines.')
    let debit = 0
    let credit = 0
    for (const row of lines) {
      const d = number(row.debit || 0, 0, 2147483647)
      const c = number(row.credit || 0, 0, 2147483647)
      check((d === 0) !== (c === 0), 'Each line needs a debit or credit amount.')
      debit += d
      credit += c
    }
    check(debit === credit && debit > 0, 'Debits and credits must balance.', 409)
    const fy = await one(
      db,
      `SELECT id,closed_at FROM fiscal_years WHERE society=$1 AND starts_on<=$2 AND ends_on>=$2`,
      [slug, date],
    )
    check(fy && !fy.closed_at, 'No open financial year covers this date.', 409)
    const voucher = await one(
      db,
      `INSERT INTO vouchers(society,number,voucher_date,narration,fiscal_year,status,posted_by,posted_at)
       VALUES($1,$2,$3,$4,$5,'Posted', $6, now()) RETURNING id`,
      [slug, line(b.number, 'Voucher number'), date, line(b.narration, 'Narration', 240), fy.id, actor.login],
    )
    for (const row of lines) {
      await db.query(
        `INSERT INTO voucher_lines(voucher,account,debit,credit,department,project) VALUES($1,$2,$3,$4,$5,$6)`,
        [
          voucher.id,
          key(row.account),
          row.debit || 0,
          row.credit || 0,
          row.department || null,
          row.project ? line(row.project, 'Project', 80) : null,
        ],
      )
    }
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'budget') {
    deny(r.budget)
    const year = await one(db, `SELECT id FROM fiscal_years WHERE society=$1 AND id=$2`, [slug, key(b.fiscalYear)])
    check(year, 'Select a financial year.')
    const budget = await one(
      db,
      `INSERT INTO budgets(society,fiscal_year,name,department,project) VALUES($1,$2,$3,$4,$5) RETURNING id`,
      [
        slug,
        year.id,
        line(b.name, 'Budget name'),
        b.department || null,
        b.project ? line(b.project, 'Project', 80) : null,
      ],
    )
    await db.query(
      `INSERT INTO budget_revisions(budget,effective_on,amount,actor) VALUES($1,$2,$3,$4)`,
      [budget.id, dateOnly(b.effectiveOn), number(b.amount, 0, 2147483647), actor.login],
    )
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'budgetRevision') {
    deny(r.budget)
    const budget = await one(db, `SELECT id FROM budgets WHERE society=$1 AND id=$2`, [slug, key(b.id)])
    check(budget, 'Budget not found.', 404)
    await db.query(
      `INSERT INTO budget_revisions(budget,effective_on,amount,actor) VALUES($1,$2,$3,$4)`,
      [budget.id, dateOnly(b.effectiveOn), number(b.amount, 0, 2147483647), actor.login],
    )
    await db.query('UPDATE budgets SET version=version+1 WHERE id=$1', [budget.id])
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  if (b.op === 'reconcile') {
    deny(r.reconcile)
    const account = await one(
      db,
      `SELECT id FROM ledger_accounts WHERE society=$1 AND id=$2 AND kind='Asset'`,
      [slug, key(b.account)],
    )
    check(account, 'Select a valid asset account.')
    const payment = await one(
      db,
      `SELECT * FROM access_payments WHERE society=$1 AND id=$2 AND status='Verified'`,
      [slug, key(b.payment)],
    )
    check(payment, 'Select a verified payment.', 409)
    await db.query(
      `INSERT INTO bank_reconciliations(society,account,statement_on,reference,amount,matched_payment,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        slug,
        account.id,
        dateOnly(b.statementOn),
        line(b.reference, 'Statement reference', 80),
        payment.amount,
        payment.id,
        actor.login,
      ],
    )
    await db.query('UPDATE access_settings SET version=version+1 WHERE society=$1', [slug])
    return
  }
  check(false, 'Unknown operation.', 400)
}

export async function accounting(pool, slug, surface, token, q, b = null) {
  deny(['office', 'staff'].includes(surface) && token)
  await transaction(pool, (db) => finishDepartures(db, slug))
  return transaction(pool, async (db) => {
    const write = !!b
    const ctx = await context(db, slug, surface, token, write)
    ctx.rights = rights(ctx)
    if (!b) return workspace(ctx)
    await mutate(ctx, b)
    ctx.settings = await one(db, 'SELECT * FROM access_settings WHERE society=$1', [slug])
    return workspace(ctx)
  })
}
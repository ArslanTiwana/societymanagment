export const defaultAccounts = [
  ['1000', 'Cash', 'Asset'],
  ['1010', 'Bank', 'Asset'],
  ['2000', 'Accounts payable', 'Liability'],
  ['3000', 'Society fund', 'Equity'],
  ['4000', 'Maintenance income', 'Income'],
  ['4010', 'Utility income', 'Income'],
  ['5000', 'Operations expense', 'Expense'],
  ['5010', 'Payroll expense', 'Expense'],
]

export async function ensureChart(db, slug) {
  const row = await db.query('SELECT 1 FROM ledger_accounts WHERE society=$1 LIMIT 1', [slug])
  if (row.rowCount) return
  for (const [code, name, kind] of defaultAccounts) {
    await db.query('INSERT INTO ledger_accounts(society,code,name,kind) VALUES($1,$2,$3,$4)', [
      slug,
      code,
      name,
      kind,
    ])
  }
}
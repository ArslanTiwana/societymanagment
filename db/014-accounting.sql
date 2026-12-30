CREATE TABLE IF NOT EXISTS ledger_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  code text NOT NULL,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Asset', 'Liability', 'Income', 'Expense', 'Equity')),
  parent uuid REFERENCES ledger_accounts(id),
  active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS ledger_account_code ON ledger_accounts(society, lower(code));
CREATE TABLE IF NOT EXISTS fiscal_years (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  label text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK (ends_on > starts_on),
  closed_at timestamptz,
  UNIQUE (society, starts_on)
);
CREATE TABLE IF NOT EXISTS vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  number text NOT NULL,
  voucher_date date NOT NULL,
  narration text NOT NULL,
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Posted')),
  fiscal_year uuid REFERENCES fiscal_years(id),
  posted_by text,
  posted_at timestamptz,
  version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS voucher_number ON vouchers(society, lower(number));
CREATE TABLE IF NOT EXISTS voucher_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher uuid NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
  account uuid NOT NULL REFERENCES ledger_accounts(id),
  debit integer NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit integer NOT NULL DEFAULT 0 CHECK (credit >= 0),
  department uuid,
  project text,
  CHECK ((debit = 0) <> (credit = 0))
);
CREATE INDEX IF NOT EXISTS voucher_line_account ON voucher_lines(account);
CREATE TABLE IF NOT EXISTS bank_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  account uuid NOT NULL REFERENCES ledger_accounts(id),
  statement_on date NOT NULL,
  reference text NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  matched_payment uuid REFERENCES access_payments(id),
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (matched_payment)
);
CREATE TABLE IF NOT EXISTS budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  fiscal_year uuid NOT NULL REFERENCES fiscal_years(id),
  name text NOT NULL,
  department uuid,
  project text,
  version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS budget_name ON budgets(society, fiscal_year, lower(name));
CREATE TABLE IF NOT EXISTS budget_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget uuid NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
  effective_on date NOT NULL,
  amount integer NOT NULL CHECK (amount >= 0),
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS budget_revision_effective ON budget_revisions(budget, effective_on DESC);
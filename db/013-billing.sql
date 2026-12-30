CREATE TABLE IF NOT EXISTS billing_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  name text NOT NULL,
  schedule text NOT NULL CHECK (schedule IN ('Monthly', 'OneTime')),
  utility boolean NOT NULL DEFAULT false,
  amount integer NOT NULL CHECK (amount >= 0),
  due_days integer NOT NULL DEFAULT 14 CHECK (due_days >= 0 AND due_days <= 3650),
  criteria jsonb NOT NULL DEFAULT '{}',
  effective_from date NOT NULL,
  effective_to date,
  archived_at timestamptz,
  version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_rate_name ON billing_rates(society, lower(name));
CREATE TABLE IF NOT EXISTS billing_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  property uuid NOT NULL,
  rate uuid REFERENCES billing_rates(id),
  kind text NOT NULL CHECK (kind IN ('Waive', 'CustomAmount', 'FixedPayer')),
  value jsonb NOT NULL DEFAULT '{}',
  effective_from date NOT NULL,
  effective_to date,
  FOREIGN KEY (society, property) REFERENCES access_properties(society, id)
);
CREATE INDEX IF NOT EXISTS billing_exception_property ON billing_exceptions(society, property);
CREATE TABLE IF NOT EXISTS billing_runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  society text NOT NULL REFERENCES societies(slug),
  period date NOT NULL,
  utility_only boolean NOT NULL DEFAULT false,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS billing_issued (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  property uuid NOT NULL,
  bill uuid NOT NULL REFERENCES resident_records(id),
  rate uuid REFERENCES billing_rates(id),
  period_key text NOT NULL,
  rate_snapshot jsonb NOT NULL,
  run_id bigint REFERENCES billing_runs(id),
  UNIQUE (society, bill),
  UNIQUE (society, property, rate, period_key),
  FOREIGN KEY (society, property) REFERENCES access_properties(society, id)
);
CREATE INDEX IF NOT EXISTS billing_issued_property ON billing_issued(society, period_key);
ALTER TABLE resident_records ADD COLUMN IF NOT EXISTS principal integer;
ALTER TABLE resident_records ADD COLUMN IF NOT EXISTS penalty integer NOT NULL DEFAULT 0;
ALTER TABLE resident_records ADD COLUMN IF NOT EXISTS waived_penalty integer NOT NULL DEFAULT 0;
UPDATE resident_records SET principal = charge WHERE kind = 'Bill' AND principal IS NULL;
ALTER TABLE resident_records DROP CONSTRAINT IF EXISTS resident_records_check;
ALTER TABLE resident_records DROP CONSTRAINT IF EXISTS resident_records_bill_amounts;
ALTER TABLE resident_records ADD CONSTRAINT resident_records_bill_amounts CHECK (
  paid >= 0
  AND charge >= paid
  AND penalty >= 0
  AND waived_penalty >= 0
  AND waived_penalty <= penalty
  AND (kind <> 'Bill' OR (principal IS NOT NULL AND charge = principal + penalty - waived_penalty))
);
CREATE TABLE IF NOT EXISTS billing_settings (
  society text PRIMARY KEY REFERENCES societies(slug),
  reminder_days integer[] NOT NULL DEFAULT '{7,14}',
  late_kind text NOT NULL DEFAULT 'Fixed' CHECK (late_kind IN ('Fixed', 'None')),
  late_amount integer NOT NULL DEFAULT 0 CHECK (late_amount >= 0),
  grace_days integer NOT NULL DEFAULT 0 CHECK (grace_days >= 0 AND grace_days <= 365),
  version integer NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS recovery_waivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  bill uuid NOT NULL REFERENCES resident_records(id),
  amount integer NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  note text NOT NULL DEFAULT '',
  requested_by text NOT NULL,
  decided_by text,
  decided_at timestamptz,
  version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS recovery_waiver_pending ON recovery_waivers(bill) WHERE status = 'Pending';
CREATE TABLE IF NOT EXISTS recovery_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  bill uuid NOT NULL REFERENCES resident_records(id),
  due_on date NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  paid integer NOT NULL DEFAULT 0 CHECK (paid >= 0 AND paid <= amount),
  note text NOT NULL DEFAULT '',
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS recovery_notices (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  society text NOT NULL REFERENCES societies(slug),
  bill uuid NOT NULL REFERENCES resident_records(id),
  kind text NOT NULL,
  message text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO billing_settings(society) SELECT slug FROM societies ON CONFLICT DO NOTHING;
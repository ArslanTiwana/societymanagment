CREATE TABLE IF NOT EXISTS dashboard_layouts (
 society text NOT NULL REFERENCES societies(slug), account text NOT NULL,
 ordering text[] NOT NULL, hidden text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(society,account)
);
CREATE TABLE IF NOT EXISTS infrastructure_readings (
 society text PRIMARY KEY REFERENCES societies(slug), categories jsonb NOT NULL,
 version integer NOT NULL DEFAULT 1, updated_by text, updated_at timestamptz DEFAULT now()
);
ALTER TABLE access_properties ADD COLUMN IF NOT EXISTS facts jsonb NOT NULL DEFAULT '{}';
ALTER TABLE resident_records ADD COLUMN IF NOT EXISTS issued_on date DEFAULT (now() AT TIME ZONE 'Asia/Karachi')::date;
ALTER TABLE access_payments ADD COLUMN IF NOT EXISTS paid_on date;
UPDATE access_payments SET paid_on=(submitted_at AT TIME ZONE 'Asia/Karachi')::date WHERE paid_on IS NULL;
ALTER TABLE access_payments ALTER COLUMN paid_on SET DEFAULT (now() AT TIME ZONE 'Asia/Karachi')::date;
ALTER TABLE access_payments ALTER COLUMN paid_on SET NOT NULL;
ALTER TABLE access_payments ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'Bank';
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS block text;
CREATE TABLE IF NOT EXISTS collection_cases (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, society text NOT NULL REFERENCES societies(slug),
 bill uuid NOT NULL REFERENCES resident_records(id), effective date NOT NULL, stage text NOT NULL, actor text NOT NULL
);
CREATE INDEX IF NOT EXISTS collection_case_idx ON collection_cases(society,bill,effective DESC,id DESC);
-- Effective-dated reporting entries. Transactional collections are read directly from access_payments.
CREATE TABLE IF NOT EXISTS financial_activity (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL REFERENCES societies(slug),
 effective date NOT NULL, kind text NOT NULL, description text NOT NULL, amount integer NOT NULL CHECK(amount>0),
 account text, department uuid, actor text NOT NULL, recorded_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_period ON financial_activity(society,effective);
CREATE INDEX IF NOT EXISTS payment_period ON access_payments(society,paid_on);
CREATE TABLE IF NOT EXISTS dashboard_notices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL REFERENCES societies(slug),
 title text NOT NULL, message text NOT NULL, module text NOT NULL, critical boolean NOT NULL,
 recipients text[] NOT NULL DEFAULT '{}', work_id integer REFERENCES work_items(id),
 created_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz, actor text NOT NULL
);

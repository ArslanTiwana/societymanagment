-- Employee self-service requests on Module 32 (leave stays on hr_leave)

CREATE TABLE IF NOT EXISTS hr_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL REFERENCES access_people(id),
  kind text NOT NULL CHECK (kind IN ('Payslip','Advance')),
  status text NOT NULL DEFAULT 'Requested' CHECK (status IN ('Requested','Approved','Rejected')),
  amount_pkr integer CHECK (amount_pkr IS NULL OR amount_pkr >= 0),
  note text NOT NULL DEFAULT '',
  actor text NOT NULL,
  decided_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_requests_society ON hr_requests(society, person, status);

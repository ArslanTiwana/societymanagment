-- Module 32: HR and payroll extending the permanent employee registry (D275, D97–D99, D169)

CREATE TABLE IF NOT EXISTS hr_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  full_name text NOT NULL,
  position text NOT NULL,
  status text NOT NULL DEFAULT 'Applied'
    CHECK (status IN ('Applied','Shortlisted','Offered','Hired','Rejected')),
  note text NOT NULL DEFAULT '',
  hired_person uuid REFERENCES access_people(id),
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS hr_applications_society ON hr_applications(society, status);

CREATE TABLE IF NOT EXISTS hr_profiles (
  person uuid PRIMARY KEY REFERENCES access_people(id),
  society text NOT NULL REFERENCES societies(slug),
  phone text,
  cnic text,
  address text,
  joined_on date,
  department text,
  emergency jsonb NOT NULL DEFAULT '{}',
  version integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS hr_profiles_society ON hr_profiles(society);

CREATE TABLE IF NOT EXISTS hr_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  name text NOT NULL,
  days text[] NOT NULL DEFAULT '{}',
  starts time NOT NULL,
  ends time NOT NULL,
  version integer NOT NULL DEFAULT 1,
  UNIQUE (society, name)
);

CREATE TABLE IF NOT EXISTS hr_shift_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL REFERENCES access_people(id),
  shift_id uuid NOT NULL REFERENCES hr_shifts(id),
  starts date NOT NULL,
  ends date,
  actor text NOT NULL
);
CREATE INDEX IF NOT EXISTS hr_shift_assign_person ON hr_shift_assignments(society, person);

CREATE TABLE IF NOT EXISTS hr_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL REFERENCES access_people(id),
  work_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('Present','Absent','Leave','Holiday')),
  hours integer NOT NULL DEFAULT 0 CHECK (hours >= 0 AND hours <= 24),
  actor text NOT NULL,
  UNIQUE (society, person, work_date)
);

CREATE TABLE IF NOT EXISTS hr_leave (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL REFERENCES access_people(id),
  kind text NOT NULL,
  starts date NOT NULL,
  ends date NOT NULL,
  days integer NOT NULL CHECK (days > 0),
  status text NOT NULL DEFAULT 'Requested' CHECK (status IN ('Requested','Approved','Rejected')),
  note text NOT NULL DEFAULT '',
  actor text NOT NULL,
  decided_by text,
  CHECK (ends >= starts)
);

CREATE TABLE IF NOT EXISTS hr_discipline (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL REFERENCES access_people(id),
  occurred_on date NOT NULL,
  kind text NOT NULL,
  note text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hr_pay_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL REFERENCES access_people(id),
  kind text NOT NULL CHECK (kind IN ('Salary','Allowance','Deduction')),
  name text NOT NULL,
  amount_pkr integer NOT NULL CHECK (amount_pkr >= 0),
  effective_from date NOT NULL,
  actor text NOT NULL
);

CREATE TABLE IF NOT EXISTS hr_overtime (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL REFERENCES access_people(id),
  work_date date NOT NULL,
  hours integer NOT NULL CHECK (hours > 0 AND hours <= 24),
  amount_pkr integer NOT NULL CHECK (amount_pkr >= 0),
  actor text NOT NULL,
  UNIQUE (society, person, work_date)
);

CREATE TABLE IF NOT EXISTS hr_advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL REFERENCES access_people(id),
  amount_pkr integer NOT NULL CHECK (amount_pkr > 0),
  recovered_pkr integer NOT NULL DEFAULT 0 CHECK (recovered_pkr >= 0 AND recovered_pkr <= amount_pkr),
  granted_on date NOT NULL,
  note text NOT NULL DEFAULT '',
  actor text NOT NULL
);

CREATE TABLE IF NOT EXISTS hr_payslips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL REFERENCES access_people(id),
  period_start date NOT NULL,
  period_end date NOT NULL,
  gross_pkr integer NOT NULL,
  deductions_pkr integer NOT NULL,
  overtime_pkr integer NOT NULL,
  advances_pkr integer NOT NULL,
  net_pkr integer NOT NULL,
  lines jsonb NOT NULL DEFAULT '[]',
  issued_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  CHECK (period_end >= period_start),
  UNIQUE (society, person, period_start, period_end)
);

CREATE TABLE IF NOT EXISTS hr_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL REFERENCES access_people(id),
  settled_on date NOT NULL,
  amount_pkr integer NOT NULL CHECK (amount_pkr >= 0),
  note text NOT NULL DEFAULT '',
  actor text NOT NULL,
  UNIQUE (society, person)
);
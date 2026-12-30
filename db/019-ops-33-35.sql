-- Modules 33–35: procurement, projects, fleet (D276–D278)

CREATE TABLE IF NOT EXISTS vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  name text NOT NULL,
  contact text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society, name)
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  vendor_id uuid NOT NULL REFERENCES vendors(id),
  title text NOT NULL,
  amount_pkr integer NOT NULL CHECK (amount_pkr >= 0),
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Submitted','Approved','Rejected')),
  work_id integer REFERENCES work_items(id),
  actor text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS purchase_orders_society ON purchase_orders(society, status);

CREATE TABLE IF NOT EXISTS inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  name text NOT NULL,
  unit text NOT NULL DEFAULT 'unit',
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  UNIQUE (society, name)
);

CREATE TABLE IF NOT EXISTS inventory_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  po_id uuid REFERENCES purchase_orders(id),
  direction text NOT NULL CHECK (direction IN ('In','Out')),
  quantity integer NOT NULL CHECK (quantity > 0),
  note text NOT NULL DEFAULT '',
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  name text NOT NULL,
  budget_pkr integer NOT NULL DEFAULT 0 CHECK (budget_pkr >= 0),
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Complete')),
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society, name)
);

CREATE TABLE IF NOT EXISTS project_contractors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  vendor_id uuid REFERENCES vendors(id)
);

CREATE TABLE IF NOT EXISTS project_boq (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  description text NOT NULL,
  qty integer NOT NULL CHECK (qty > 0),
  rate_pkr integer NOT NULL CHECK (rate_pkr >= 0),
  amount_pkr integer NOT NULL CHECK (amount_pkr >= 0)
);

CREATE TABLE IF NOT EXISTS project_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  due_on date,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Done'))
);

CREATE TABLE IF NOT EXISTS project_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label text NOT NULL,
  note text NOT NULL DEFAULT '',
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS project_inspections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  inspected_on date NOT NULL,
  findings text NOT NULL,
  actor text NOT NULL
);

CREATE TABLE IF NOT EXISTS project_measures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  recorded_on date NOT NULL,
  description text NOT NULL,
  quantity integer NOT NULL CHECK (quantity >= 0),
  actor text NOT NULL
);

CREATE TABLE IF NOT EXISTS project_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  contractor_id uuid REFERENCES project_contractors(id),
  amount_pkr integer NOT NULL CHECK (amount_pkr >= 0),
  retention_pkr integer NOT NULL DEFAULT 0 CHECK (retention_pkr >= 0),
  payable_pkr integer NOT NULL CHECK (payable_pkr >= 0),
  billed_on date NOT NULL,
  actor text NOT NULL
);

CREATE TABLE IF NOT EXISTS project_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  issued_on date NOT NULL,
  note text NOT NULL DEFAULT '',
  actor text NOT NULL
);

CREATE TABLE IF NOT EXISTS fleet_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  kind text NOT NULL CHECK (kind IN ('Vehicle','Machinery')),
  name text NOT NULL,
  registration text,
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Retired')),
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society, name)
);

CREATE TABLE IF NOT EXISTS fleet_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  unit_id uuid NOT NULL REFERENCES fleet_units(id) ON DELETE CASCADE,
  person uuid REFERENCES access_people(id),
  crew text NOT NULL DEFAULT '',
  route_id uuid REFERENCES sanitation_routes(id),
  starts date NOT NULL,
  ends date,
  actor text NOT NULL
);

CREATE TABLE IF NOT EXISTS fleet_fuel (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  unit_id uuid NOT NULL REFERENCES fleet_units(id) ON DELETE CASCADE,
  filled_on date NOT NULL,
  litres integer NOT NULL CHECK (litres > 0),
  amount_pkr integer NOT NULL DEFAULT 0 CHECK (amount_pkr >= 0),
  actor text NOT NULL
);

CREATE TABLE IF NOT EXISTS fleet_maintenance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  unit_id uuid NOT NULL REFERENCES fleet_units(id) ON DELETE CASCADE,
  serviced_on date NOT NULL,
  note text NOT NULL,
  amount_pkr integer NOT NULL DEFAULT 0 CHECK (amount_pkr >= 0),
  actor text NOT NULL
);
CREATE INDEX IF NOT EXISTS fleet_units_society ON fleet_units(society, status);

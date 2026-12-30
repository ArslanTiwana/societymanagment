-- Modules 26–31: complaints, field work, assets, sanitation, water, shared facilities

ALTER TABLE resident_records ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}';
ALTER TABLE resident_records ADD COLUMN IF NOT EXISTS reference text;
CREATE UNIQUE INDEX IF NOT EXISTS resident_ticket_ref ON resident_records(society, reference)
 WHERE reference IS NOT NULL;

ALTER TABLE work_items ADD COLUMN IF NOT EXISTS parent_id integer REFERENCES work_items(id);

CREATE TABLE IF NOT EXISTS ticket_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  record_id uuid NOT NULL REFERENCES resident_records(id),
  work_item_id integer REFERENCES work_items(id),
  label text NOT NULL,
  name text NOT NULL,
  mime text NOT NULL,
  content bytea NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL
);
CREATE INDEX IF NOT EXISTS ticket_attachments_record ON ticket_attachments(society, record_id);

CREATE TABLE IF NOT EXISTS infrastructure_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  name text NOT NULL,
  kind text NOT NULL,
  qr_code text NOT NULL,
  location jsonb NOT NULL DEFAULT '{}',
  map_ref text,
  purchase jsonb NOT NULL DEFAULT '{}',
  warranty_ends date,
  maintenance_schedule text,
  disposed_at timestamptz,
  version integer NOT NULL DEFAULT 1,
  UNIQUE (society, qr_code)
);
CREATE INDEX IF NOT EXISTS infrastructure_assets_society ON infrastructure_assets(society, kind);

CREATE TABLE IF NOT EXISTS asset_repairs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  asset_id uuid NOT NULL REFERENCES infrastructure_assets(id),
  work_item_id integer NOT NULL UNIQUE REFERENCES work_items(id),
  cost_pkr integer NOT NULL CHECK (cost_pkr >= 0),
  note text NOT NULL DEFAULT '',
  repaired_at date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Karachi')::date,
  actor text NOT NULL
);

CREATE TABLE IF NOT EXISTS sanitation_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  name text NOT NULL,
  area text NOT NULL,
  schedule_days text[] NOT NULL DEFAULT '{}',
  vehicle text,
  crew text[] NOT NULL DEFAULT '{}',
  version integer NOT NULL DEFAULT 1,
  UNIQUE (society, name)
);

CREATE TABLE IF NOT EXISTS sanitation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  route_id uuid NOT NULL REFERENCES sanitation_routes(id),
  run_date date NOT NULL,
  status text NOT NULL DEFAULT 'Scheduled',
  missed boolean NOT NULL DEFAULT false,
  notes text NOT NULL DEFAULT '',
  actor text NOT NULL,
  UNIQUE (society, route_id, run_date)
);

CREATE TABLE IF NOT EXISTS water_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  name text NOT NULL,
  location jsonb NOT NULL DEFAULT '{}',
  version integer NOT NULL DEFAULT 1,
  UNIQUE (society, name)
);

CREATE TABLE IF NOT EXISTS water_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  area_id uuid NOT NULL REFERENCES water_areas(id),
  window_label text NOT NULL,
  starts time NOT NULL,
  ends time NOT NULL,
  version integer NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS water_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  area_id uuid REFERENCES water_areas(id),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Tube well', 'Pump', 'Tank')),
  asset_id uuid REFERENCES infrastructure_assets(id),
  version integer NOT NULL DEFAULT 1,
  UNIQUE (society, name)
);

CREATE TABLE IF NOT EXISTS tanker_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  record_id uuid REFERENCES resident_records(id),
  area_id uuid REFERENCES water_areas(id),
  property uuid REFERENCES access_properties(id),
  address text NOT NULL,
  status text NOT NULL DEFAULT 'Requested',
  dispatched_at timestamptz,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS water_outages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  area_id uuid NOT NULL REFERENCES water_areas(id),
  title text NOT NULL,
  message text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  water_point_id uuid REFERENCES water_points(id),
  notice_id uuid REFERENCES dashboard_notices(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  actor text NOT NULL
);

CREATE TABLE IF NOT EXISTS shared_facilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  name text NOT NULL,
  kind text NOT NULL,
  location jsonb NOT NULL DEFAULT '{}',
  hours jsonb NOT NULL DEFAULT '{}',
  version integer NOT NULL DEFAULT 1,
  UNIQUE (society, name)
);

CREATE TABLE IF NOT EXISTS facility_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  facility_id uuid NOT NULL REFERENCES shared_facilities(id),
  task text NOT NULL,
  scheduled_on date NOT NULL,
  assigned_to uuid REFERENCES access_people(id),
  status text NOT NULL DEFAULT 'Scheduled',
  inspection_notes text NOT NULL DEFAULT '',
  record_id uuid REFERENCES resident_records(id),
  actor text NOT NULL
);
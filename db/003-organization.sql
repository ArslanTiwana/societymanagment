-- One versioned organization per society. Work items retain the routing and approval
-- plan in force at intake, independent of later changes to a department or rule.
CREATE TABLE IF NOT EXISTS organizations (
 society text PRIMARY KEY REFERENCES societies(slug),
 state jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS organization_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 society text NOT NULL REFERENCES societies(slug),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 actor text NOT NULL, event text NOT NULL, snapshot jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS org_history_idx ON organization_history(society,id DESC);
CREATE TABLE IF NOT EXISTS department_notices (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 society text NOT NULL REFERENCES societies(slug),
 recipients text[] NOT NULL, message text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 seen text[] NOT NULL DEFAULT '{}'
);
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS department_id uuid;
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS unit_id uuid;
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'Open';
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS routing jsonb NOT NULL DEFAULT '{}';
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS request_id uuid REFERENCES resident_records(id);
CREATE UNIQUE INDEX IF NOT EXISTS linked_service_item ON work_items(request_id);
CREATE INDEX IF NOT EXISTS active_department_queue ON work_items(society,department_id,unit_id) WHERE resolved_at IS NULL;
ALTER TABLE resident_records ADD COLUMN IF NOT EXISTS category_id uuid;

-- These credentials and sessions are intentionally separate from super administrators.
CREATE TABLE IF NOT EXISTS access_settings (
 society text PRIMARY KEY REFERENCES societies(slug), prefix text NOT NULL DEFAULT '',
 digits int NOT NULL DEFAULT 4, next_number int NOT NULL DEFAULT 1001, step int NOT NULL DEFAULT 1,
 version int NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS access_people (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL REFERENCES societies(slug),
 kind text NOT NULL CHECK (kind IN ('owner','family','renter','administrator','employee')),
 full_name text NOT NULL, login text NOT NULL, digest text, initial boolean DEFAULT true,
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','ended','deceased','inactive')),
 email text, verified boolean DEFAULT false,
 job text, end_date date, end_reason text, roles uuid[] DEFAULT '{}', overrides jsonb NOT NULL DEFAULT '{}',
 attempts integer DEFAULT 0, attempted_at timestamptz, created_at timestamptz DEFAULT now(),
 UNIQUE(society,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS account_number ON access_people(society,lower(login),(kind IN ('employee','administrator')));
CREATE TABLE IF NOT EXISTS access_sessions (
 digest text PRIMARY KEY, person uuid NOT NULL REFERENCES access_people(id), expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS account_sessions ON access_sessions(person);
CREATE TABLE IF NOT EXISTS access_roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL REFERENCES societies(slug),
 name text NOT NULL, permissions jsonb NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS role_name ON access_roles(society,lower(name));
CREATE TABLE IF NOT EXISTS access_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, society text NOT NULL REFERENCES societies(slug),
 actor text NOT NULL, affected uuid NOT NULL, event text NOT NULL CHECK (event IN ('Created','Suspended','Permissions changed')),
 at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(society,affected) REFERENCES access_people(society,id)
);
CREATE TABLE IF NOT EXISTS access_properties (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL REFERENCES societies(slug),
 address text NOT NULL, holder uuid NOT NULL, shares jsonb NOT NULL, inheritance boolean DEFAULT false,
 UNIQUE(society,id), FOREIGN KEY(society,holder) REFERENCES access_people(society,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS office_address ON access_properties(society,lower(address));
CREATE TABLE IF NOT EXISTS access_transfers (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, society text NOT NULL, property uuid NOT NULL,
 event text NOT NULL, original jsonb NOT NULL, resulting jsonb NOT NULL, at timestamptz DEFAULT now(),
 FOREIGN KEY(society,property) REFERENCES access_properties(society,id)
);
CREATE TABLE IF NOT EXISTS access_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL, property uuid NOT NULL, person uuid NOT NULL,
 state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','confirm','vacated','ended')),
 portion text, starts date, ends date, agreement bytea, closed_at timestamptz,
 FOREIGN KEY(society,property) REFERENCES access_properties(society,id),
 FOREIGN KEY(society,person) REFERENCES access_people(society,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS current_links ON access_links(society,property,person) WHERE state<>'ended';
CREATE INDEX IF NOT EXISTS people_links ON access_links(person);
CREATE TABLE IF NOT EXISTS resident_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL, property uuid NOT NULL,
 person uuid NOT NULL, kind text NOT NULL, title text NOT NULL, status text NOT NULL DEFAULT 'Open',
 charge integer NOT NULL DEFAULT 0, paid integer NOT NULL DEFAULT 0, payer uuid,
 portion text, due_at timestamptz, refund_percent int, refund_due integer, retained boolean DEFAULT false,
 FOREIGN KEY(society,property) REFERENCES access_properties(society,id),
 FOREIGN KEY(society,person) REFERENCES access_people(society,id),
 FOREIGN KEY(society,payer) REFERENCES access_people(society,id),
 CHECK(paid>=0 AND charge>=paid AND refund_percent BETWEEN 0 AND 100)
);
CREATE TABLE IF NOT EXISTS access_tokens (
 digest text PRIMARY KEY, person uuid NOT NULL REFERENCES access_people(id),
 purpose text NOT NULL, destination text NOT NULL, sent_at timestamptz DEFAULT now(),
 expires_at timestamptz NOT NULL, UNIQUE(person,purpose)
);
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS department text NOT NULL DEFAULT 'General Administration';
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES access_people(id);
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS approval boolean NOT NULL DEFAULT false;
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS escalated boolean NOT NULL DEFAULT false;
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS resolved_staff uuid REFERENCES access_people(id);
CREATE TABLE IF NOT EXISTS work_handover (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, item int NOT NULL REFERENCES work_items(id),
 previous uuid, assigned uuid, changed_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS installation_log (name text PRIMARY KEY, applied_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS access_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL, bill uuid NOT NULL REFERENCES resident_records(id),
 person uuid NOT NULL, amount int NOT NULL CHECK (amount>0), reference text NOT NULL,
 status text NOT NULL DEFAULT 'Pending', submitted_at timestamptz DEFAULT now(), reviewed_by text, reviewed_at timestamptz,
 FOREIGN KEY(society,person) REFERENCES access_people(society,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS pending_payment_claim ON access_payments(bill) WHERE status='Pending';
CREATE UNIQUE INDEX IF NOT EXISTS accepted_payment_reference ON access_payments(society,lower(reference)) WHERE status!='Rejected';

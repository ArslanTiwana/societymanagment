-- Only an approved membership has a corresponding access_people owner.
-- Pending applications are never portal identities. Approval preserves the UUID.
CREATE TABLE IF NOT EXISTS memberships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 society text NOT NULL REFERENCES societies(slug),
 owner_id uuid,
 name text NOT NULL,
 type text NOT NULL CHECK (type IN ('Individual','Company','Organization')),
 status text NOT NULL CHECK (status IN ('Pending','Approved','Rejected')),
 id_type text CHECK (id_type IN ('CNIC','NICOP','Passport','Registration')),
 identity text,
 phone text NOT NULL DEFAULT '',
 email text,
 representatives jsonb NOT NULL DEFAULT '[]',
 reason text,
 created timestamptz NOT NULL DEFAULT now(),
 approved timestamptz,
 UNIQUE(society,id),
 CHECK ((status='Approved' AND owner_id IS NOT NULL AND owner_id=id) OR (status<>'Approved' AND owner_id IS NULL)),
 CHECK ((identity IS NULL) = (id_type IS NULL)),
 FOREIGN KEY (society,owner_id) REFERENCES access_people(society,id)
);
-- An NICOP and a CNIC for the same national identity number are one identity.
CREATE UNIQUE INDEX IF NOT EXISTS membership_identity ON memberships (
 society,(CASE WHEN id_type='NICOP' THEN 'CNIC' ELSE id_type END),identity
) WHERE identity IS NOT NULL;

CREATE TABLE IF NOT EXISTS membership_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 society text NOT NULL, member uuid NOT NULL,
 event text NOT NULL, note text NOT NULL DEFAULT '', at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (society,member) REFERENCES memberships(society,id)
);
CREATE INDEX IF NOT EXISTS member_history ON membership_events(society,member,id DESC);
CREATE TABLE IF NOT EXISTS ownership_nominees (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 society text NOT NULL, member uuid NOT NULL, property uuid NOT NULL,
 records jsonb NOT NULL, registered_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz,
 FOREIGN KEY (society,property) REFERENCES access_properties(society,id),
 FOREIGN KEY (society,member) REFERENCES memberships(society,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS current_nominees ON ownership_nominees(society,member,property) WHERE ended_at IS NULL;
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS membership_id uuid;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='work_items'::regclass AND conname='membership_case') THEN
   ALTER TABLE work_items ADD CONSTRAINT membership_case FOREIGN KEY(society,membership_id)
    REFERENCES memberships(society,id);
 END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS membership_work ON work_items(society,membership_id)
 WHERE membership_id IS NOT NULL AND resolved_at IS NULL;

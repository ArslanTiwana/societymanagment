CREATE TABLE IF NOT EXISTS service_settings (
 society text NOT NULL REFERENCES societies(slug),
 module text NOT NULL CHECK (module IN ('09','10','11')),
 config jsonb NOT NULL DEFAULT '{}',
 PRIMARY KEY(society,module)
);
CREATE TABLE IF NOT EXISTS service_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 society text NOT NULL REFERENCES societies(slug),
 module text NOT NULL CHECK(module IN ('09','10','11')),
 reference text NOT NULL,
 title text NOT NULL,
 property uuid,
 file_id uuid,
 applicant uuid NOT NULL,
 status text NOT NULL,
 data jsonb NOT NULL DEFAULT '{}',
 history jsonb NOT NULL DEFAULT '[]',
 created_at timestamptz NOT NULL DEFAULT now(),
 closed_at timestamptz,
 issued date,
 expires date,
 revoked_at timestamptz,
 token text UNIQUE,
 letter jsonb,
 UNIQUE (society,id),
 UNIQUE (society,reference),
 FOREIGN KEY(society,property) REFERENCES access_properties(society,id),
 FOREIGN KEY(society,file_id) REFERENCES booking_files(society,id),
 FOREIGN KEY(society,applicant) REFERENCES access_people(society,id),
 CHECK(expires IS NULL OR expires>=issued)
);
CREATE INDEX IF NOT EXISTS case_register ON service_cases(society,module,created_at DESC);
CREATE INDEX IF NOT EXISTS case_titles ON service_cases(society,property);
CREATE INDEX IF NOT EXISTS case_files ON service_cases(society,file_id);
CREATE TABLE IF NOT EXISTS case_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 society text NOT NULL, case_id uuid NOT NULL,
 name text NOT NULL, label text NOT NULL, mime text NOT NULL, content bytea NOT NULL,
 at timestamptz NOT NULL DEFAULT now(), actor text NOT NULL,
 FOREIGN KEY(society,case_id) REFERENCES service_cases(society,id)
);
CREATE INDEX IF NOT EXISTS case_contents ON case_documents(society,case_id);
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS case_id uuid;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='work_items'::regclass AND conname='application_case') THEN
 ALTER TABLE work_items ADD CONSTRAINT application_case FOREIGN KEY(society,case_id) REFERENCES service_cases(society,id);
 END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS case_work ON work_items(society,case_id)
 WHERE case_id IS NOT NULL AND resolved_at IS NULL;

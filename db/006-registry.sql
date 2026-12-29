-- Buildings group independently registered holdings. They are never billed as an extra unit.
CREATE TABLE IF NOT EXISTS registry_buildings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL REFERENCES societies(slug),
 reference text NOT NULL, name text NOT NULL, location jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(society,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS building_reference ON registry_buildings(society, lower(reference));
ALTER TABLE access_properties ADD COLUMN IF NOT EXISTS registry_ref text NOT NULL
 DEFAULT ('P-' || upper(left(gen_random_uuid()::text,8)));
ALTER TABLE access_properties ADD COLUMN IF NOT EXISTS registry_class text;
ALTER TABLE access_properties ADD COLUMN IF NOT EXISTS building_id uuid;
ALTER TABLE access_properties ADD COLUMN IF NOT EXISTS unit_label text;
ALTER TABLE access_properties ADD COLUMN IF NOT EXISTS floor_label text;
ALTER TABLE access_properties ADD COLUMN IF NOT EXISTS retired_at timestamptz;
ALTER TABLE access_properties ADD COLUMN IF NOT EXISTS registered_at timestamptz NOT NULL DEFAULT now();
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='access_properties'::regclass AND conname='unit_parent') THEN
  ALTER TABLE access_properties ADD CONSTRAINT unit_parent FOREIGN KEY(society,building_id) REFERENCES registry_buildings(society,id);
 END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS registry_reference ON access_properties(society,lower(registry_ref));
CREATE UNIQUE INDEX IF NOT EXISTS registry_unit ON access_properties(society,building_id,lower(unit_label)) WHERE building_id IS NOT NULL AND retired_at IS NULL;
CREATE TABLE IF NOT EXISTS registry_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, society text NOT NULL REFERENCES societies(slug),
 event text NOT NULL, actor text NOT NULL, reason text,
 inputs uuid[] NOT NULL DEFAULT '{}', outputs uuid[] NOT NULL DEFAULT '{}',
 recorded_at timestamptz NOT NULL DEFAULT now(), snapshot jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS registry_events_by_society ON registry_events(society,id DESC);

ALTER TABLE access_properties ADD COLUMN IF NOT EXISTS location jsonb NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS land_settings (
 society text PRIMARY KEY REFERENCES societies(slug), version int NOT NULL DEFAULT 1,
 active_plan uuid, palette jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS land_parcels (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL REFERENCES societies(slug),
 mouza text NOT NULL, khasra text NOT NULL, khewat text NOT NULL, khatooni text,
 area text NOT NULL, notes text, acquisition jsonb NOT NULL DEFAULT '{}',
 owners jsonb NOT NULL DEFAULT '[]', disputes jsonb NOT NULL DEFAULT '[]',
 UNIQUE(society,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS parcel_reference ON land_parcels(society,lower(mouza),lower(khasra),lower(khewat));
CREATE TABLE IF NOT EXISTS land_links (
 society text NOT NULL, parcel uuid NOT NULL, property uuid NOT NULL,
 PRIMARY KEY (society,parcel,property),
 FOREIGN KEY(society,parcel) REFERENCES land_parcels(society,id),
 FOREIGN KEY(society,property) REFERENCES access_properties(society,id)
);
CREATE TABLE IF NOT EXISTS land_features (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL REFERENCES societies(slug),
 kind text NOT NULL, name text NOT NULL, points jsonb NOT NULL, width int NOT NULL DEFAULT 18,
 property uuid, parcel uuid, archived boolean NOT NULL DEFAULT false, created_at timestamptz DEFAULT now(),
 FOREIGN KEY(society,parcel) REFERENCES land_parcels(society,id),
 FOREIGN KEY(society,property) REFERENCES access_properties(society,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS mapped_property ON land_features(society,property) WHERE NOT archived;
CREATE INDEX IF NOT EXISTS map_layer ON land_features(society,kind);
CREATE TABLE IF NOT EXISTS land_changes (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, society text NOT NULL REFERENCES societies(slug),
 actor text NOT NULL, action text NOT NULL, target uuid, before_data jsonb, after_data jsonb,
 changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS land_changes_idx ON land_changes(society,id DESC);
CREATE TABLE IF NOT EXISTS land_files (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL REFERENCES societies(slug), parcel uuid,
 kind text NOT NULL, title text NOT NULL, reference text, filename text NOT NULL, mime text NOT NULL,
 bytes int NOT NULL, author uuid NOT NULL, uploaded_by text NOT NULL,
 created_at timestamptz DEFAULT now(), published_at timestamptz, alignment jsonb NOT NULL DEFAULT '{}',
 FOREIGN KEY(society,parcel) REFERENCES land_parcels(society,id), UNIQUE(society,id)
);
CREATE INDEX IF NOT EXISTS plan_versions ON land_files(society,published_at DESC);
CREATE TABLE IF NOT EXISTS land_chunks (
 society text NOT NULL, file_id uuid NOT NULL, part int NOT NULL, content bytea NOT NULL,
 PRIMARY KEY (society,file_id,part),
 FOREIGN KEY (society,file_id) REFERENCES land_files(society,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS map_preferences (
 society text NOT NULL REFERENCES societies(slug), principal uuid NOT NULL, preferences jsonb NOT NULL,
 PRIMARY KEY (society,principal)
);
INSERT INTO land_settings(society) SELECT slug FROM societies ON CONFLICT DO NOTHING;

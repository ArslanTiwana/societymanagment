-- Module 40: reports, imports, backups (D283). Audit tables stay config_history / access_audit.

CREATE TABLE IF NOT EXISTS backup_settings (
  society text PRIMARY KEY REFERENCES societies(slug),
  frequency text NOT NULL DEFAULT 'Weekly' CHECK (frequency IN ('Daily','Weekly','Manual')),
  retain_days integer NOT NULL DEFAULT 30 CHECK (retain_days BETWEEN 1 AND 3650),
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS data_backups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  kind text NOT NULL DEFAULT 'Scheduled' CHECK (kind IN ('Scheduled','Manual')),
  actor text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS data_backups_society ON data_backups(society, created_at DESC);

CREATE TABLE IF NOT EXISTS import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  kind text NOT NULL CHECK (kind IN ('Property','Identity')),
  status text NOT NULL DEFAULT 'Preview' CHECK (status IN ('Preview','Committed')),
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS import_batches_society ON import_batches(society, created_at DESC);

CREATE TABLE IF NOT EXISTS import_rows (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id uuid NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
  society text NOT NULL REFERENCES societies(slug),
  line integer NOT NULL,
  status text NOT NULL CHECK (status IN ('Ready','Error','Duplicate')),
  message text NOT NULL,
  payload jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS import_rows_batch ON import_rows(batch_id, line);

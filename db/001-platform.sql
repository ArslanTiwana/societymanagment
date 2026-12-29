CREATE TABLE IF NOT EXISTS platform (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  name text NOT NULL, revision integer NOT NULL DEFAULT 1
);
INSERT INTO platform(name) VALUES ('SocietyManagment') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS societies (
  slug text PRIMARY KEY,
  profile jsonb NOT NULL,
  modules jsonb NOT NULL,
  features jsonb NOT NULL,
  rules jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- A null society is reserved for the single platform principal.
CREATE TABLE IF NOT EXISTS administrators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text REFERENCES societies(slug),
  username text NOT NULL,
  digest text NOT NULL,
  initial boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  retired_at timestamptz,
  failures integer NOT NULL DEFAULT 0,
  first_failure timestamptz,
  CHECK (society IS NOT NULL OR retired_at IS NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS single_platform ON administrators((true)) WHERE society IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS single_officer ON administrators(society) WHERE retired_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS historic_handle ON administrators(society,lower(username));

CREATE TABLE IF NOT EXISTS sessions (
  digest text PRIMARY KEY,
  principal uuid NOT NULL REFERENCES administrators(id),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS config_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  society text REFERENCES societies(slug),
  actor uuid NOT NULL REFERENCES administrators(id),
  description text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}',
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS history_lookup ON config_history(society,id DESC);

-- Common work register. All submissions and availability changes lock the society first.
CREATE TABLE IF NOT EXISTS work_items (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  society text NOT NULL REFERENCES societies(slug),
  module text NOT NULL,
  title text NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  snapshots jsonb NOT NULL,
  resolved_at timestamptz,
  resolution text,
  resolved_by uuid REFERENCES administrators(id)
);
CREATE INDEX IF NOT EXISTS active_queue ON work_items(society,module) WHERE resolved_at IS NULL;

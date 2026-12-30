-- Modules 37–39: legal archive, in-app notifications, community services (D280–D282)

CREATE TABLE IF NOT EXISTS legal_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  reference text NOT NULL,
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','On hold','Closed','Archived')),
  notes text NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (society, reference)
);
CREATE INDEX IF NOT EXISTS legal_cases_society ON legal_cases(society, status, created_at DESC);

CREATE TABLE IF NOT EXISTS legal_updates (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  society text NOT NULL REFERENCES societies(slug),
  case_id uuid NOT NULL REFERENCES legal_cases(id) ON DELETE CASCADE,
  body text NOT NULL,
  actor text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS legal_updates_case ON legal_updates(case_id, id DESC);

CREATE TABLE IF NOT EXISTS legal_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  case_id uuid REFERENCES legal_cases(id) ON DELETE SET NULL,
  title text NOT NULL,
  name text NOT NULL,
  mime text NOT NULL,
  content bytea NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS legal_documents_society ON legal_documents(society, created_at DESC);

CREATE TABLE IF NOT EXISTS inbox_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid,
  audience text NOT NULL DEFAULT 'person' CHECK (audience IN ('person','office')),
  title text NOT NULL,
  body text NOT NULL,
  href text NOT NULL DEFAULT '',
  source text NOT NULL,
  unread boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (person) REFERENCES access_people(id)
);
CREATE INDEX IF NOT EXISTS inbox_person_idx ON inbox_notifications(society, person, created_at DESC);
CREATE INDEX IF NOT EXISTS inbox_office_idx ON inbox_notifications(society, audience, created_at DESC)
  WHERE audience = 'office';

CREATE TABLE IF NOT EXISTS community_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  property uuid NOT NULL,
  person uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Sale','Rent')),
  title text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Closed')),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (society, property) REFERENCES access_properties(society, id),
  FOREIGN KEY (person) REFERENCES access_people(id)
);
CREATE INDEX IF NOT EXISTS community_listings_society ON community_listings(society, status, created_at DESC);

CREATE TABLE IF NOT EXISTS community_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL,
  property uuid,
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (person) REFERENCES access_people(id)
);
CREATE INDEX IF NOT EXISTS community_feedback_society ON community_feedback(society, created_at DESC);

CREATE TABLE IF NOT EXISTS community_lost (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Lost','Found')),
  title text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Claimed','Closed')),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (person) REFERENCES access_people(id)
);
CREATE INDEX IF NOT EXISTS community_lost_society ON community_lost(society, status, created_at DESC);

CREATE TABLE IF NOT EXISTS community_polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  options jsonb NOT NULL,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Closed')),
  version integer NOT NULL DEFAULT 1,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_polls_society ON community_polls(society, created_at DESC);

CREATE TABLE IF NOT EXISTS community_votes (
  poll_id uuid NOT NULL REFERENCES community_polls(id) ON DELETE CASCADE,
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL,
  choice text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, person),
  FOREIGN KEY (person) REFERENCES access_people(id)
);

CREATE TABLE IF NOT EXISTS community_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  title text NOT NULL,
  body text NOT NULL,
  venue text NOT NULL DEFAULT '',
  starts_on date NOT NULL,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Cancelled','Closed')),
  version integer NOT NULL DEFAULT 1,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_events_society ON community_events(society, starts_on DESC);

CREATE TABLE IF NOT EXISTS community_invites (
  event_id uuid NOT NULL REFERENCES community_events(id) ON DELETE CASCADE,
  society text NOT NULL REFERENCES societies(slug),
  person uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, person),
  FOREIGN KEY (person) REFERENCES access_people(id)
);

CREATE TABLE IF NOT EXISTS community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  title text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'Published' CHECK (status IN ('Published','Withdrawn')),
  version integer NOT NULL DEFAULT 1,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_posts_society ON community_posts(society, created_at DESC);

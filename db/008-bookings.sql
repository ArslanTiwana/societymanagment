CREATE TABLE IF NOT EXISTS booking_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  name text NOT NULL, terms jsonb NOT NULL, archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(society,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS plan_name ON booking_plans(society,lower(name));

CREATE TABLE IF NOT EXISTS booking_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society text NOT NULL REFERENCES societies(slug),
  reference text NOT NULL, ref_key text NOT NULL, holder uuid NOT NULL, booked date NOT NULL,
  category text NOT NULL, size text NOT NULL, plan_id uuid NOT NULL,
  plan jsonb NOT NULL, original jsonb NOT NULL, schedule jsonb NOT NULL,
  status text NOT NULL CHECK(status IN ('Pending','Booked','Rejected','Allotted')), reason text,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(society,id), UNIQUE(society,ref_key),
  FOREIGN KEY(society,holder) REFERENCES memberships(society,id),
  FOREIGN KEY(society,plan_id) REFERENCES booking_plans(society,id)
);

CREATE TABLE IF NOT EXISTS booking_holders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, society text NOT NULL,
  file_id uuid NOT NULL, holder uuid NOT NULL, since date NOT NULL, reference text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(society,file_id) REFERENCES booking_files(society,id),
  FOREIGN KEY(society,holder) REFERENCES memberships(society,id)
);
CREATE INDEX IF NOT EXISTS booking_chain ON booking_holders(society,file_id,id);
CREATE TABLE IF NOT EXISTS booking_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL, file_id uuid NOT NULL,
  installment integer NOT NULL CHECK(installment>=0),
  payer uuid NOT NULL, reference text NOT NULL, ref_key text NOT NULL,
  channel text NOT NULL CHECK(channel IN ('Cash','Cheque','Bank','Wallet')),
  amount integer NOT NULL CHECK(amount>0), paid_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(society,ref_key),
  FOREIGN KEY(society,file_id) REFERENCES booking_files(society,id),
  FOREIGN KEY(society,payer) REFERENCES memberships(society,id)
);
CREATE INDEX IF NOT EXISTS booking_receipts ON booking_payments(society,file_id,paid_on);
CREATE TABLE IF NOT EXISTS booking_allotments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society text NOT NULL, file_id uuid NOT NULL,
  property uuid NOT NULL, method text NOT NULL CHECK(method IN ('Manual','External ballot')),
  decision text NOT NULL, allotted date NOT NULL, letter text NOT NULL, snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(society,file_id),UNIQUE(society,property),UNIQUE(society,letter),
  FOREIGN KEY(society,file_id) REFERENCES booking_files(society,id),
  FOREIGN KEY(society,property) REFERENCES access_properties(society,id)
);
CREATE TABLE IF NOT EXISTS booking_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, society text NOT NULL, file_id uuid NOT NULL,
  event text NOT NULL, snapshot jsonb NOT NULL, at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(society,file_id) REFERENCES booking_files(society,id)
);
CREATE INDEX IF NOT EXISTS booking_history ON booking_events(society,file_id,id);
ALTER TABLE work_items ADD COLUMN IF NOT EXISTS booking_id uuid;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='work_items'::regclass AND conname='booking_case') THEN
   ALTER TABLE work_items ADD CONSTRAINT booking_case FOREIGN KEY(society,booking_id)
    REFERENCES booking_files(society,id);
 END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS booking_work ON work_items(society,booking_id)
 WHERE booking_id IS NOT NULL AND resolved_at IS NULL;

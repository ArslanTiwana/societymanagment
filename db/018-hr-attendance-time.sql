ALTER TABLE hr_attendance ADD COLUMN IF NOT EXISTS marked_at timestamptz;
UPDATE hr_attendance SET marked_at = now() WHERE marked_at IS NULL;

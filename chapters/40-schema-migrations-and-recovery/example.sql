-- An entirely disposable migration demonstration.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';
CREATE SCHEMA desk_ch40_demo;
CREATE TABLE desk_ch40_demo.schema_migrations (
  version integer PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE desk_ch40_demo.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  title text NOT NULL,
  urgency text NOT NULL CHECK (urgency IN ('high', 'normal', 'low'))
);
INSERT INTO desk_ch40_demo.tickets (ticket_id, owner_id, title, urgency) VALUES
  (101, 1, 'Cannot sign in', 'high'),
  (102, 1, 'Invoice missing', 'normal'),
  (103, 2, 'Change email', 'low');
INSERT INTO desk_ch40_demo.schema_migrations (version) VALUES (1);

-- Version 2: expand, backfill, enforce, and record.
ALTER TABLE desk_ch40_demo.tickets ADD COLUMN priority integer;
UPDATE desk_ch40_demo.tickets SET priority = CASE urgency
  WHEN 'high' THEN 1
  WHEN 'normal' THEN 2
  WHEN 'low' THEN 3
END;
ALTER TABLE desk_ch40_demo.tickets ALTER COLUMN priority SET DEFAULT 2;
ALTER TABLE desk_ch40_demo.tickets
  ADD CONSTRAINT priority_range CHECK (priority BETWEEN 1 AND 3) NOT VALID;
ALTER TABLE desk_ch40_demo.tickets VALIDATE CONSTRAINT priority_range;
ALTER TABLE desk_ch40_demo.tickets ALTER COLUMN priority SET NOT NULL;
INSERT INTO desk_ch40_demo.schema_migrations (version) VALUES (2);

SAVEPOINT before_trial;
ALTER TABLE desk_ch40_demo.tickets ADD COLUMN trial_only text;
ROLLBACK TO SAVEPOINT before_trial;
SELECT ticket_id, urgency, priority
FROM desk_ch40_demo.tickets ORDER BY ticket_id;
SELECT version FROM desk_ch40_demo.schema_migrations ORDER BY version;
SELECT EXISTS (
  SELECT 1 FROM pg_attribute
  WHERE attrelid = 'desk_ch40_demo.tickets'::regclass
    AND attname = 'trial_only' AND NOT attisdropped
);
ROLLBACK;

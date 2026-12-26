-- Run only through verify-live.sh on Chapter 29's disposable PostgreSQL 18.
-- TEMP tables belong to this psql session and disappear when it disconnects.
CREATE TEMP TABLE ch62_tickets (
  id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved')),
  UNIQUE (id, owner_id)
) ON COMMIT PRESERVE ROWS;
CREATE TEMP TABLE ch62_outbox (
  event_id text PRIMARY KEY,
  ticket_id integer NOT NULL,
  owner_id integer NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved')),
  published_at timestamptz,
  FOREIGN KEY (ticket_id, owner_id) REFERENCES ch62_tickets (id, owner_id)
) ON COMMIT PRESERVE ROWS;
INSERT INTO ch62_tickets (id, owner_id, status) VALUES (12, 7, 'open');

-- Both writes commit together. A real handler must generate its own event ID,
-- check the UPDATE row count and use the SAME checked-out pg client.
BEGIN;
SET LOCAL statement_timeout = '10s';
UPDATE ch62_tickets SET status = 'resolved'
WHERE id = 12 AND owner_id = 7 AND status = 'open';
INSERT INTO ch62_outbox (event_id, ticket_id, owner_id, status)
VALUES ('evt-00000001', 12, 7, 'resolved');
COMMIT;
DO $verify_commit$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM ch62_tickets WHERE id = 12 AND owner_id = 7 AND status = 'resolved')
     OR NOT EXISTS (SELECT 1 FROM ch62_outbox WHERE event_id = 'evt-00000001' AND published_at IS NULL)
     OR (SELECT count(*) FROM ch62_outbox) <> 1 THEN
    RAISE EXCEPTION 'ticket and committed intent do not match';
  END IF;
END;
$verify_commit$;
SELECT 'CH62_COMMIT_CONFIRMED';

-- Catch an expected uniqueness error in a PL/pgSQL exception block.
-- PostgreSQL rolls back ALL database changes within that block, including
-- the attempted status reversal, even though the outer transaction commits.
BEGIN;
DO $verify_rollback$
DECLARE saw_duplicate boolean := false;
BEGIN
  BEGIN
    UPDATE ch62_tickets SET status = 'open' WHERE id = 12 AND owner_id = 7;
    INSERT INTO ch62_outbox (event_id, ticket_id, owner_id, status)
    VALUES ('evt-00000001', 12, 7, 'open');
  EXCEPTION WHEN unique_violation THEN
    saw_duplicate := true;
  END;
  IF NOT saw_duplicate THEN RAISE EXCEPTION 'duplicate event should have been rejected'; END IF;
  IF NOT EXISTS (SELECT 1 FROM ch62_tickets WHERE id = 12 AND status = 'resolved') THEN
    RAISE EXCEPTION 'failed outbox insertion left a ticket change';
  END IF;
  IF (SELECT count(*) FROM ch62_outbox) <> 1 THEN
    RAISE EXCEPTION 'unexpected outbox row after rollback';
  END IF;
END;
$verify_rollback$;
COMMIT;
SELECT 'CH62_FAILED_INSERT_ROLLED_BACK';

-- An unauthorised owner must not change the ticket or create an event.
BEGIN;
DO $verify_owner$
DECLARE affected bigint;
BEGIN
  UPDATE ch62_tickets SET status = 'in_progress'
  WHERE id = 12 AND owner_id = 8;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'other owner changed the ticket'; END IF;
END;
$verify_owner$;
COMMIT;
DO $verify_final$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM ch62_tickets WHERE id = 12 AND owner_id = 7 AND status = 'resolved')
    OR (SELECT count(*) FROM ch62_outbox WHERE published_at IS NULL) <> 1 THEN
    RAISE EXCEPTION 'unexpected final ticket or pending intent';
  END IF;
END;
$verify_final$;
SELECT 'CH62_OWNER_DENIED_AND_INTENT_PENDING';

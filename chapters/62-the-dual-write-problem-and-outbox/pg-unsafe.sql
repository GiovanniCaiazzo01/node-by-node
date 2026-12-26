-- Intentionally WRONG: the ticket commits before a separate outbox write.
-- Temporary tables isolate this negative example to the current session.
CREATE TEMP TABLE ch62_tickets (
  id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved'))
) ON COMMIT PRESERVE ROWS;
CREATE TEMP TABLE ch62_outbox (
  event_id text PRIMARY KEY,
  ticket_id integer NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved'))
) ON COMMIT PRESERVE ROWS;
INSERT INTO ch62_tickets (id, owner_id, status) VALUES (12, 7, 'open');

BEGIN;
UPDATE ch62_tickets SET status = 'resolved' WHERE id = 12 AND owner_id = 7;
COMMIT;
SELECT 'CH62_NEGATIVE_SQL_RAN';

-- An invalid intent is rejected; the earlier COMMIT cannot be undone.
DO $unsafe$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    INSERT INTO ch62_outbox (event_id, ticket_id, status)
    VALUES ('evt-00000001', 12, 'not_a_ticket_status');
  EXCEPTION WHEN check_violation THEN
    rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'expected outbox constraint rejection'; END IF;
  IF EXISTS (SELECT 1 FROM ch62_tickets WHERE id = 12 AND status = 'resolved')
     AND NOT EXISTS (SELECT 1 FROM ch62_outbox WHERE ticket_id = 12) THEN
    RAISE EXCEPTION 'CH62_UNSAFE_DUAL_WRITE_WITHOUT_INTENT';
  END IF;
  RAISE EXCEPTION 'negative fixture no longer exposes the intended gap';
END;
$unsafe$;

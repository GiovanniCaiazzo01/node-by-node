-- Validate migrated data and constraints before ROLLBACK.
DO $ch40_verify$
DECLARE
  proposed_priority integer;
  violated_constraint text;
BEGIN
  IF (SELECT count(*) FROM desk_ch40_lab.tickets) <> 3 THEN
    RAISE EXCEPTION 'ticket count changed';
  END IF;
  IF (SELECT count(*) FROM desk_ch40_lab.tickets
      WHERE (ticket_id = 101 AND owner_id = 1 AND title = 'Cannot sign in' AND urgency = 'high' AND priority = 1)
         OR (ticket_id = 102 AND owner_id = 1 AND title = 'Invoice missing' AND urgency = 'normal' AND priority = 2)
         OR (ticket_id = 103 AND owner_id = 2 AND title = 'Change email' AND urgency = 'low' AND priority = 3)
     ) <> 3 THEN
    RAISE EXCEPTION 'historical urgency mapping changed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'desk_ch40_lab.tickets'::regclass
      AND attname = 'priority' AND atttypid = 'integer'::regtype
      AND attnotnull AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'priority must be integer NOT NULL';
  END IF;
  IF (SELECT count(*) FROM desk_ch40_lab.schema_migrations) <> 2
     OR NOT EXISTS (SELECT 1 FROM desk_ch40_lab.schema_migrations WHERE version = 1)
     OR NOT EXISTS (SELECT 1 FROM desk_ch40_lab.schema_migrations WHERE version = 2) THEN
    RAISE EXCEPTION 'expected versions 1 and 2';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_attribute
    WHERE attrelid = 'desk_ch40_lab.tickets'::regclass
      AND attname = 'trial_only' AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'trial column survived savepoint rollback';
  END IF;

  INSERT INTO desk_ch40_lab.tickets (ticket_id, owner_id, title, urgency)
    VALUES (104, 1, 'New ticket', 'normal');
  IF (SELECT priority FROM desk_ch40_lab.tickets WHERE ticket_id = 104) IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'incorrect default priority';
  END IF;
  FOREACH proposed_priority IN ARRAY ARRAY[1, 2, 3] LOOP
    UPDATE desk_ch40_lab.tickets SET priority = proposed_priority WHERE ticket_id = 104;
    IF (SELECT priority FROM desk_ch40_lab.tickets WHERE ticket_id = 104) IS DISTINCT FROM proposed_priority THEN
      RAISE EXCEPTION 'expected to store valid priority %', proposed_priority;
    END IF;
  END LOOP;
  FOREACH proposed_priority IN ARRAY ARRAY[-1, 0, 4, 5] LOOP
    BEGIN
      UPDATE desk_ch40_lab.tickets SET priority = proposed_priority WHERE ticket_id = 104;
      RAISE EXCEPTION 'out-of-range priority % accepted', proposed_priority;
    EXCEPTION WHEN check_violation THEN
      GET STACKED DIAGNOSTICS violated_constraint = CONSTRAINT_NAME;
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'desk_ch40_lab.tickets'::regclass
          AND a.attname = 'priority' AND c.conname = violated_constraint
          AND c.contype = 'c' AND c.convalidated
      ) THEN
        RAISE EXCEPTION 'invalid priority % must be rejected by a validated CHECK on priority', proposed_priority;
      END IF;
    END;
  END LOOP;
  BEGIN
    UPDATE desk_ch40_lab.tickets SET priority = NULL WHERE ticket_id = 104;
    RAISE EXCEPTION 'NULL priority accepted';
  EXCEPTION WHEN not_null_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO desk_ch40_lab.schema_migrations (version) VALUES (2);
    RAISE EXCEPTION 'duplicate version accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END;
$ch40_verify$;
SELECT 'CH40_ASSERTIONS_PASSED';

-- Run after the trusted answer in the same transaction.
DO $ch31_verify$
BEGIN
  IF (SELECT count(*) FROM desk_ch31_lab.users) <> 2 OR
     (SELECT count(*) FROM desk_ch31_lab.tickets) <> 3 THEN
    RAISE EXCEPTION 'wrong row count';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch31_lab.users WHERE user_id = 1 AND email = 'alex@example.test'
  ) OR NOT EXISTS (
    SELECT 1 FROM desk_ch31_lab.users WHERE user_id = 2 AND email = 'blair@example.test'
  ) THEN
    RAISE EXCEPTION 'wrong users';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch31_lab.tickets
    WHERE ticket_id = 101 AND owner_id = 1 AND title = 'Cannot sign in'
      AND priority = 2 AND external_ref IS NULL AND resolved_note IS NULL
      AND (resolved_note = 'Invoice sent') IS UNKNOWN
  ) OR NOT EXISTS (
    SELECT 1 FROM desk_ch31_lab.tickets
    WHERE ticket_id = 102 AND owner_id = 1 AND title = 'Invoice missing'
      AND priority = 1 AND external_ref = 'EXT-102' AND resolved_note = 'Invoice sent'
  ) OR NOT EXISTS (
    SELECT 1 FROM desk_ch31_lab.tickets
    WHERE ticket_id = 103 AND owner_id = 2 AND title = 'Change email'
      AND priority = 3 AND external_ref IS NULL AND resolved_note IS NULL
  ) THEN
    RAISE EXCEPTION 'wrong ticket values or NULL/default behavior';
  END IF;

  BEGIN
    INSERT INTO desk_ch31_lab.users (user_id, email)
    VALUES (3, 'alex@example.test');
    RAISE EXCEPTION 'duplicate email accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO desk_ch31_lab.tickets (ticket_id, owner_id, title)
    VALUES (901, 999, 'Orphan');
    RAISE EXCEPTION 'unknown owner accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO desk_ch31_lab.tickets (ticket_id, owner_id, title, priority)
    VALUES (902, 1, 'Bad priority', 4);
    RAISE EXCEPTION 'out-of-range priority accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO desk_ch31_lab.tickets (ticket_id, owner_id, title, priority)
    VALUES (903, 1, 'Null priority', NULL);
    RAISE EXCEPTION 'NULL priority accepted';
  EXCEPTION WHEN not_null_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO desk_ch31_lab.tickets (ticket_id, owner_id, title, external_ref)
    VALUES (904, 1, 'Duplicate reference', 'EXT-102');
    RAISE EXCEPTION 'duplicate reference accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END;
$ch31_verify$;
SELECT 'CH31_ASSERTIONS_PASSED';

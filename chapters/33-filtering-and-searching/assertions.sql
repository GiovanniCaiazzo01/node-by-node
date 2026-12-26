-- The reader's solution must be SELECT-only; check the fixture survived.
DO $ch33_assert$
BEGIN
  IF (SELECT count(*) FROM desk_ch33_lab.tickets) <> 9 THEN
    RAISE EXCEPTION 'seed row count changed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch33_lab.tickets
    WHERE ticket_id = 108 AND owner_id = 2 AND status = 'in_progress'
      AND title = 'Urgent invoice'
  ) THEN
    RAISE EXCEPTION 'cross-owner trap row changed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch33_lab.tickets
    WHERE ticket_id = 107 AND owner_id = 1
      AND created_at = TIMESTAMP '2026-10-06 00:00:00'
  ) THEN
    RAISE EXCEPTION 'time boundary row changed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch33_lab.tickets
    WHERE ticket_id = 109 AND owner_id = 1
      AND status = 'resolved' AND resolved_note IS NULL
  ) THEN
    RAISE EXCEPTION 'NULL note example changed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch33_lab.tickets
    WHERE ticket_id = 106 AND owner_id = 1 AND title = 'Discount_100%'
  ) THEN
    RAISE EXCEPTION 'literal percent example changed';
  END IF;
END;
$ch33_assert$;
SELECT 'CH33_ASSERTIONS_PASSED';

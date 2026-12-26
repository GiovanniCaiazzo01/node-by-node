-- Verify the positive final state inside the checker's transaction.
CREATE FUNCTION desk_ch38_lab.check_final_state(expected_owner integer, expected_revision integer)
RETURNS text LANGUAGE plpgsql AS $ch38_check$
BEGIN
  IF (SELECT count(*) FROM desk_ch38_lab.tickets) <> 3 THEN
    RAISE EXCEPTION 'unexpected ticket count';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch38_lab.tickets
    WHERE ticket_id = 101 AND owner_id = expected_owner
      AND revision = expected_revision AND status = 'open'
  ) THEN
    RAISE EXCEPTION 'ticket 101 has wrong final state';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch38_lab.tickets
    WHERE ticket_id = 102 AND owner_id = 2
      AND revision = 5 AND status = 'open'
  ) THEN
    RAISE EXCEPTION 'ticket 102 changed or disappeared';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch38_lab.tickets
    WHERE ticket_id = 103 AND owner_id = 1
      AND revision = 0 AND status = 'open'
  ) THEN
    RAISE EXCEPTION 'ticket 103 changed or disappeared';
  END IF;
  RETURN 'CH38_ASSERTIONS_PASSED';
END;
$ch38_check$;

SELECT desk_ch38_lab.check_final_state(:target_owner, :final_revision);

-- Verify the final state before the checker rolls back.
DO $ch32_verify$
BEGIN
  IF (SELECT count(*) FROM desk_ch32_lab.tickets) <> 2 THEN
    RAISE EXCEPTION 'unexpected ticket count';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch32_lab.tickets
    WHERE ticket_id = 200 AND owner_id = 3
      AND title = 'Existing queue ticket' AND status = 'open'
  ) THEN
    RAISE EXCEPTION 'protected ticket was changed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM desk_ch32_lab.tickets
    WHERE ticket_id = 201 AND owner_id = 1
      AND title = 'Password reset' AND status = 'in_progress'
  ) THEN
    RAISE EXCEPTION 'ticket 201 has wrong final state';
  END IF;
  IF EXISTS (SELECT 1 FROM desk_ch32_lab.tickets WHERE ticket_id = 202) THEN
    RAISE EXCEPTION 'ticket 202 was not deleted';
  END IF;
END;
$ch32_verify$;
SELECT 'CH32_ASSERTIONS_PASSED';

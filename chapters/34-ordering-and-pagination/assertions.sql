-- Verify the complete fixture is unchanged before rollback.
DO $ch34_verify$
BEGIN
  IF (SELECT count(*) FROM desk_ch34_lab.tickets) <> 9
     OR (SELECT count(*) FROM desk_ch34_lab.tickets
           WHERE (ticket_id = 101 AND owner_id = 1
                  AND title = 'Password reset'
                  AND created_at = TIMESTAMP '2026-10-05 09:00:00'
                  AND reviewed_at IS NULL)
              OR (ticket_id = 102 AND owner_id = 1
                  AND title = 'Invoice missing'
                  AND created_at = TIMESTAMP '2026-10-05 09:00:00'
                  AND reviewed_at = TIMESTAMP '2026-10-06 11:00:00')
              OR (ticket_id = 103 AND owner_id = 1
                  AND title = 'Cannot log in'
                  AND created_at = TIMESTAMP '2026-10-04 12:00:00'
                  AND reviewed_at IS NULL)
              OR (ticket_id = 104 AND owner_id = 1
                  AND title = 'Update contact'
                  AND created_at = TIMESTAMP '2026-10-03 08:00:00'
                  AND reviewed_at = TIMESTAMP '2026-10-05 08:00:00')
              OR (ticket_id = 105 AND owner_id = 1
                  AND title = 'Return request'
                  AND created_at = TIMESTAMP '2026-10-03 08:00:00'
                  AND reviewed_at IS NULL)
              OR (ticket_id = 106 AND owner_id = 1
                  AND title = 'Resolved question'
                  AND created_at = TIMESTAMP '2026-10-02 16:00:00'
                  AND reviewed_at = TIMESTAMP '2026-10-07 07:00:00')
              OR (ticket_id = 900 AND owner_id = 2
                  AND title = 'Private ticket'
                  AND created_at = TIMESTAMP '2026-10-09 10:00:00'
                  AND reviewed_at IS NULL)
              OR (ticket_id = 901 AND owner_id = 2
                  AND title = 'Private follow-up'
                  AND created_at = TIMESTAMP '2026-10-03 08:00:00'
                  AND reviewed_at = TIMESTAMP '2026-10-04 08:00:00')
              OR (ticket_id = 902 AND owner_id = 2
                  AND title = 'Private request'
                  AND created_at = TIMESTAMP '2026-10-03 07:00:00'
                  AND reviewed_at IS NULL)) <> 9 THEN
    RAISE EXCEPTION 'seed data changed or expected row missing';
  END IF;
END;
$ch34_verify$;
SELECT 'CH34_ASSERTIONS_PASSED';

-- Check that the reader's queries did not modify the fixed training data.
DO $ch36_verify$
BEGIN
  IF (SELECT count(*) FROM desk_ch36_lab.users) <> 3
     OR (SELECT count(*) FROM desk_ch36_lab.tickets) <> 9
     OR (SELECT count(*) FROM desk_ch36_lab.tags) <> 2
     OR (SELECT count(*) FROM desk_ch36_lab.ticket_tags) <> 6 THEN
    RAISE EXCEPTION 'unexpected number of seed rows';
  END IF;

  IF (SELECT count(*) FROM desk_ch36_lab.users
      WHERE (user_id, email) IN (
        (1, 'alex@example.test'), (2, 'blair@example.test'), (3, 'casey@example.test')
      )) <> 3 OR
     (SELECT count(*) FROM desk_ch36_lab.tickets
      WHERE (ticket_id, owner_id, title, status, priority) IN (
        (101, 1, 'Cannot sign in', 'open', 1),
        (102, 1, 'Invoice question', 'resolved', 1),
        (103, 1, 'Change email', 'open', 2),
        (104, 1, 'Payment review', 'in_progress', 2),
        (105, 2, 'Private request', 'open', 3),
        (106, 2, 'Closed private request', 'resolved', 3),
        (107, 3, 'Update profile', 'in_progress', 2),
        (108, 3, 'Check refund', 'in_progress', 2),
        (109, 3, 'Export receipts', 'in_progress', 2)
      )) <> 9 OR
     (SELECT count(*) FROM desk_ch36_lab.tags
      WHERE (tag_id, name) IN ((1, 'urgent'), (2, 'billing'))) <> 2 OR
     (SELECT count(*) FROM desk_ch36_lab.ticket_tags
      WHERE (ticket_id, tag_id) IN (
        (101, 1), (102, 1), (102, 2), (104, 2), (105, 1), (106, 2)
      )) <> 6 THEN
    RAISE EXCEPTION 'seed values changed';
  END IF;
END;
$ch36_verify$;
SELECT 'CH36_ASSERTIONS_PASSED';

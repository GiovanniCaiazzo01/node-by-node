-- This runs after the five learner queries but before ROLLBACK.
DO $ch35_verify$
BEGIN
  IF (SELECT count(*) FROM desk_ch35_lab.users) <> 3
     OR (SELECT count(*) FROM desk_ch35_lab.tickets) <> 6
     OR (SELECT count(*) FROM desk_ch35_lab.tags) <> 3
     OR (SELECT count(*) FROM desk_ch35_lab.ticket_tags) <> 6 THEN
    RAISE EXCEPTION 'seed row count changed';
  END IF;

  IF (SELECT count(*) FROM desk_ch35_lab.users
      WHERE (user_id, email) IN (
        (1, 'alex@example.test'), (2, 'blair@example.test'),
        (3, 'casey@example.test')
      )) <> 3
     OR (SELECT count(*) FROM desk_ch35_lab.tickets
         WHERE (ticket_id, owner_id, title) IN (
           (101, 1, 'Cannot sign in'), (102, 1, 'Invoice question'),
           (103, 2, 'Private billing request'), (104, 1, 'Change email'),
           (105, 1, 'Reset account'), (106, 2, 'Private untagged request')
         )) <> 6
     OR (SELECT count(*) FROM desk_ch35_lab.tags
         WHERE (tag_id, name) IN (
           (1, 'billing'), (2, 'urgent'), (3, 'onboarding')
         )) <> 3
     OR (SELECT count(*) FROM desk_ch35_lab.ticket_tags
         WHERE (ticket_id, tag_id) IN (
           (101, 1), (101, 2), (102, 1), (103, 1), (103, 2), (105, 2)
         )) <> 6 THEN
    RAISE EXCEPTION 'seed data changed';
  END IF;

  BEGIN
    INSERT INTO desk_ch35_lab.ticket_tags (ticket_id, tag_id)
    VALUES (999, 1);
    RAISE EXCEPTION 'orphan ticket link was accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO desk_ch35_lab.ticket_tags (ticket_id, tag_id)
    VALUES (101, 999);
    RAISE EXCEPTION 'orphan tag link was accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO desk_ch35_lab.ticket_tags (ticket_id, tag_id)
    VALUES (101, 1);
    RAISE EXCEPTION 'duplicate junction pair was accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END;
$ch35_verify$;
SELECT 'CH35_ASSERTIONS_PASSED';

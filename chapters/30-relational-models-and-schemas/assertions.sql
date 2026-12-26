-- Executed after the student's answer, within the checker's transaction.
-- The SQL exceptions turn wrong models into a failing psql exit status.
DO $ch30_assert$
DECLARE
  user_rel oid := 'desk_ch30_lab.users'::regclass;
  ticket_rel oid := 'desk_ch30_lab.tickets'::regclass;
BEGIN
  -- These are ordinary tables, not views that happen to return the fixture.
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = user_rel AND relkind = 'r') OR
     NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = ticket_rel AND relkind = 'r') THEN
    RAISE EXCEPTION 'users and tickets must be tables';
  END IF;

  IF (SELECT array_agg(user_id || '|' || email ORDER BY user_id)
      FROM desk_ch30_lab.users) IS DISTINCT FROM
      ARRAY['1|alex@example.test', '2|blair@example.test']::text[] THEN
    RAISE EXCEPTION 'users sample rows do not match';
  END IF;

  IF (SELECT array_agg(ticket_id || '|' || owner_id || '|' || title ORDER BY ticket_id)
      FROM desk_ch30_lab.tickets) IS DISTINCT FROM
      ARRAY['101|1|Cannot sign in', '102|1|Invoice missing', '103|2|Change email']::text[] THEN
    RAISE EXCEPTION 'tickets sample rows do not match';
  END IF;

  -- A UNIQUE constraint on another column is not a user_id primary key.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attname = 'user_id'
    WHERE c.conrelid = user_rel AND c.contype = 'p'
      AND c.conkey = ARRAY[a.attnum]::smallint[]
  ) THEN
    RAISE EXCEPTION 'users.user_id must be the primary key';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attname = 'ticket_id'
    WHERE c.conrelid = ticket_rel AND c.contype = 'p'
      AND c.conkey = ARRAY[a.attnum]::smallint[]
  ) THEN
    RAISE EXCEPTION 'tickets.ticket_id must be the primary key';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute child ON child.attrelid = ticket_rel AND child.attname = 'owner_id'
    JOIN pg_attribute parent ON parent.attrelid = user_rel AND parent.attname = 'user_id'
    WHERE c.conrelid = ticket_rel AND c.confrelid = user_rel AND c.contype = 'f'
      AND c.conkey = ARRAY[child.attnum]::smallint[]
      AND c.confkey = ARRAY[parent.attnum]::smallint[]
      AND c.convalidated AND c.conenforced
  ) THEN
    RAISE EXCEPTION 'tickets.owner_id must reference users.user_id';
  END IF;

  -- Matching sample values and key definitions does not establish column types.
  -- pg_attribute.atttypid records the declared PostgreSQL type of each column.
  IF (
    SELECT count(*)
    FROM (VALUES
      (user_rel, 'user_id'::name, 'integer'::regtype),
      (user_rel, 'email'::name, 'text'::regtype),
      (ticket_rel, 'ticket_id'::name, 'integer'::regtype),
      (ticket_rel, 'owner_id'::name, 'integer'::regtype),
      (ticket_rel, 'title'::name, 'text'::regtype)
    ) AS expected(table_oid, column_name, type_oid)
    JOIN pg_attribute a ON a.attrelid = expected.table_oid
                       AND a.attname = expected.column_name
                       AND a.atttypid = expected.type_oid
                       AND a.attnum > 0 AND NOT a.attisdropped
  ) <> 5 THEN
    RAISE EXCEPTION 'users and tickets must use the declared integer/text column types';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = user_rel AND attname = 'email' AND attnotnull) OR
     NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = ticket_rel AND attname = 'owner_id' AND attnotnull) OR
     NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = ticket_rel AND attname = 'title' AND attnotnull) THEN
    RAISE EXCEPTION 'email, owner_id and title must be required';
  END IF;

  -- A valid row set alone does not show that the database enforces the keys.
  -- EXCEPTION blocks undo their own attempted inserts when the expected error occurs.
  BEGIN
    INSERT INTO desk_ch30_lab.tickets (ticket_id, owner_id, title)
    VALUES (104, 999, 'Unknown owner');
    RAISE EXCEPTION 'orphan ticket was accepted';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO desk_ch30_lab.tickets (ticket_id, owner_id, title)
    VALUES (101, 1, 'Duplicate ticket');
    RAISE EXCEPTION 'duplicate ticket ID was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
END;
$ch30_assert$;

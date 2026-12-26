-- Check index design separately from the planner's optional index usage.
DO $ch37_verify$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_index AS i
    JOIN pg_catalog.pg_class AS ix ON ix.oid = i.indexrelid
    JOIN pg_catalog.pg_namespace AS ns ON ns.oid = ix.relnamespace
    JOIN pg_catalog.pg_am AS am ON am.oid = ix.relam
    WHERE ns.nspname = 'desk_ch37_lab'
      AND ix.relname = 'desk_ch37_owner_queue_idx'
      AND i.indrelid = 'desk_ch37_lab.tickets'::regclass
      AND am.amname = 'btree'
      AND i.indisvalid AND i.indisready AND NOT i.indisunique
      AND i.indpred IS NULL AND i.indexprs IS NULL
      AND i.indnkeyatts = 3 AND i.indnatts = 3
      -- ticket_id=1, owner_id=2, created_at=3 in this teaching table.
      AND i.indkey[0] = 2 AND i.indkey[1] = 3 AND i.indkey[2] = 1
      -- Index property positions start at 1, unlike the indkey vector.
      AND pg_catalog.pg_index_column_has_property(i.indexrelid, 1, 'asc')
      AND pg_catalog.pg_index_column_has_property(i.indexrelid, 2, 'desc')
      AND pg_catalog.pg_index_column_has_property(i.indexrelid, 3, 'desc')
  ) THEN
    RAISE EXCEPTION 'missing or incorrect owner-queue B-tree index';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_index AS i
    WHERE i.indrelid = 'desk_ch37_lab.tickets'::regclass
      AND NOT i.indisprimary
      AND i.indnatts = 1 AND i.indkey[0] = 1
  ) THEN
    RAISE EXCEPTION 'extra ticket_id index duplicates the primary-key index';
  END IF;
  IF (SELECT count(*) FROM desk_ch37_lab.tickets) <> 2400 OR
     (SELECT min(ticket_id) FROM desk_ch37_lab.tickets) <> 1 OR
     (SELECT max(ticket_id) FROM desk_ch37_lab.tickets) <> 2400 THEN
    RAISE EXCEPTION 'ticket seed IDs or row count changed';
  END IF;
  IF EXISTS (
    SELECT 1 FROM desk_ch37_lab.tickets
    WHERE owner_id IS DISTINCT FROM
          CASE WHEN ticket_id % 3 = 0 THEN 2 ELSE 1 END
       OR created_at IS DISTINCT FROM
          TIMESTAMP '2026-10-01 00:00:00' +
          (ticket_id / 2) * INTERVAL '1 minute'
       OR status IS DISTINCT FROM
          CASE WHEN ticket_id % 5 = 0 THEN 'resolved' ELSE 'open' END
       OR title IS DISTINCT FROM ('Ticket ' || ticket_id::text)
  ) THEN
    RAISE EXCEPTION 'ticket seed values changed';
  END IF;
END;
$ch37_verify$;
SELECT 'CH37_ASSERTIONS_PASSED';

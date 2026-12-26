-- Run only with a disposable PostgreSQL 18 training database.
BEGIN;
CREATE SCHEMA desk_ch37_demo;
CREATE TABLE desk_ch37_demo.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  created_at timestamp without time zone NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'resolved')),
  title text NOT NULL
);
INSERT INTO desk_ch37_demo.tickets
  (ticket_id, owner_id, created_at, status, title)
SELECT n,
       CASE WHEN n % 3 = 0 THEN 2 ELSE 1 END,
       TIMESTAMP '2026-10-01 00:00:00' + (n / 2) * INTERVAL '1 minute',
       CASE WHEN n % 5 = 0 THEN 'resolved' ELSE 'open' END,
       'Ticket ' || n::text
FROM generate_series(1, 2400) AS n;

ANALYZE desk_ch37_demo.tickets;
-- First inspect/execute the query without the new queue index.
EXPLAIN (ANALYZE, BUFFERS)
SELECT ticket_id FROM desk_ch37_demo.tickets
WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC LIMIT 3;

CREATE INDEX desk_ch37_owner_queue_idx
ON desk_ch37_demo.tickets (owner_id, created_at DESC, ticket_id DESC);

ANALYZE desk_ch37_demo.tickets;
-- Compare the plan; it is legitimate to see the same scan type.
EXPLAIN (ANALYZE, BUFFERS)
SELECT ticket_id FROM desk_ch37_demo.tickets
WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC LIMIT 3;

SELECT ticket_id FROM desk_ch37_demo.tickets
WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC LIMIT 3;

ROLLBACK;

-- The checker has already created desk_ch37_lab inside a transaction.
CREATE TABLE desk_ch37_lab.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  created_at timestamp without time zone NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'resolved')),
  title text NOT NULL
);

-- Two owners, some identical timestamps, and predictable IDs.
INSERT INTO desk_ch37_lab.tickets
  (ticket_id, owner_id, created_at, status, title)
SELECT n,
       CASE WHEN n % 3 = 0 THEN 2 ELSE 1 END,
       TIMESTAMP '2026-10-01 00:00:00' + (n / 2) * INTERVAL '1 minute',
       CASE WHEN n % 5 = 0 THEN 'resolved' ELSE 'open' END,
       'Ticket ' || n::text
FROM generate_series(1, 2400) AS n;

-- Statistics help the planner estimate the query's work.
ANALYZE desk_ch37_lab.tickets;

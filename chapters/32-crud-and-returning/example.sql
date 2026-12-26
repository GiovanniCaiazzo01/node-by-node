-- Run only on the disposable PostgreSQL training database.
BEGIN;
CREATE SCHEMA desk_ch32_demo;
CREATE TABLE desk_ch32_demo.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved'))
);
INSERT INTO desk_ch32_demo.tickets (ticket_id, owner_id, title)
VALUES (101, 1, 'Cannot sign in') RETURNING ticket_id, status;
INSERT INTO desk_ch32_demo.tickets (ticket_id, owner_id, title)
VALUES (102, 2, 'Invoice missing') RETURNING ticket_id, status;
SELECT ticket_id, title, status FROM desk_ch32_demo.tickets
WHERE owner_id = 1 ORDER BY ticket_id;
UPDATE desk_ch32_demo.tickets SET status = 'in_progress'
WHERE ticket_id = 101 AND owner_id = 1 RETURNING ticket_id, status;
-- Wrong owner: no matching row, so no RETURNING data.
UPDATE desk_ch32_demo.tickets SET status = 'resolved'
WHERE ticket_id = 101 AND owner_id = 2 RETURNING ticket_id;
DELETE FROM desk_ch32_demo.tickets
WHERE ticket_id = 102 AND owner_id = 2 RETURNING ticket_id;
SELECT ticket_id, status FROM desk_ch32_demo.tickets ORDER BY ticket_id;
ROLLBACK;

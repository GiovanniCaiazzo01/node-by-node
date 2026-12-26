-- Run only on a disposable PostgreSQL training database.
BEGIN;
CREATE SCHEMA desk_ch38_demo;
CREATE TABLE desk_ch38_demo.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0)
);
INSERT INTO desk_ch38_demo.tickets (ticket_id, owner_id) VALUES (101, 1);
SELECT revision FROM desk_ch38_demo.tickets WHERE ticket_id = 101;
SAVEPOINT before_attempt;
UPDATE desk_ch38_demo.tickets
SET revision = revision + 1 WHERE ticket_id = 101
RETURNING revision;
ROLLBACK TO SAVEPOINT before_attempt;
SELECT revision FROM desk_ch38_demo.tickets WHERE ticket_id = 101;
UPDATE desk_ch38_demo.tickets
SET revision = revision + 1
WHERE ticket_id = 101 AND owner_id = 1 AND revision = 0
RETURNING ticket_id, revision;
-- The expected revision 0 is now stale. No row is returned.
UPDATE desk_ch38_demo.tickets
SET revision = revision + 1
WHERE ticket_id = 101 AND owner_id = 1 AND revision = 0
RETURNING ticket_id, revision;
SELECT revision FROM desk_ch38_demo.tickets WHERE ticket_id = 101;
ROLLBACK;

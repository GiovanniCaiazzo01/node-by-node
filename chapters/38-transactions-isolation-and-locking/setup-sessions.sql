-- Committed training data so two separate psql sessions can see it.
-- This deliberately fails if a previous run left the schema behind; clean it first.
BEGIN;
CREATE SCHEMA desk_ch38_sessions;
CREATE TABLE desk_ch38_sessions.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0)
);
INSERT INTO desk_ch38_sessions.tickets (ticket_id, owner_id, revision)
VALUES (101, 1, 0);
COMMIT;

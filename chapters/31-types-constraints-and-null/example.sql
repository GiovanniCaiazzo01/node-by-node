-- Run only on the disposable training database.
BEGIN;
CREATE SCHEMA desk_ch31_demo;
CREATE TABLE desk_ch31_demo.users (
  user_id integer PRIMARY KEY,
  email text NOT NULL UNIQUE
);
CREATE TABLE desk_ch31_demo.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES desk_ch31_demo.users (user_id),
  title text NOT NULL,
  priority integer NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
  external_ref text UNIQUE,
  resolved_note text
);
INSERT INTO desk_ch31_demo.users (user_id, email) VALUES
  (1, 'alex@example.test'), (2, 'blair@example.test');
INSERT INTO desk_ch31_demo.tickets (ticket_id, owner_id, title)
VALUES (101, 1, 'Cannot sign in');
INSERT INTO desk_ch31_demo.tickets
  (ticket_id, owner_id, title, priority, external_ref, resolved_note)
VALUES (102, 1, 'Invoice missing', 1, 'EXT-102', 'Invoice sent');
INSERT INTO desk_ch31_demo.tickets (ticket_id, owner_id, title, priority)
VALUES (103, 2, 'Change email', 3);
SELECT ticket_id, priority, resolved_note IS NULL AS note_missing,
       (resolved_note = 'Invoice sent') IS UNKNOWN AS comparison_unknown
FROM desk_ch31_demo.tickets ORDER BY ticket_id;
SELECT ticket_id FROM desk_ch31_demo.tickets
WHERE resolved_note IS NULL ORDER BY ticket_id;
-- Predict which tickets survive ordinary and NULL-aware inequality.
SELECT ticket_id FROM desk_ch31_demo.tickets
WHERE resolved_note <> 'Invoice sent' ORDER BY ticket_id;
SELECT ticket_id FROM desk_ch31_demo.tickets
WHERE resolved_note IS DISTINCT FROM 'Invoice sent' ORDER BY ticket_id;
ROLLBACK;

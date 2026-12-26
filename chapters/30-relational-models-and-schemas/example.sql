-- Run only on the disposable training database.
BEGIN;

CREATE SCHEMA desk_ch30_demo;

CREATE TABLE desk_ch30_demo.users (
  user_id integer PRIMARY KEY,
  email text NOT NULL
);

CREATE TABLE desk_ch30_demo.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES desk_ch30_demo.users (user_id),
  title text NOT NULL
);

INSERT INTO desk_ch30_demo.users (user_id, email) VALUES
  (1, 'alex@example.test'),
  (2, 'blair@example.test');

INSERT INTO desk_ch30_demo.tickets (ticket_id, owner_id, title) VALUES
  (101, 1, 'Cannot sign in'),
  (102, 1, 'Invoice missing'),
  (103, 2, 'Change email');

SELECT ticket_id, owner_id, title
FROM desk_ch30_demo.tickets
ORDER BY ticket_id;

ROLLBACK;

-- The verifier creates desk_ch31_lab and controls the transaction.
CREATE TABLE desk_ch31_lab.users (
  user_id integer PRIMARY KEY,
  email text NOT NULL UNIQUE
);
CREATE TABLE desk_ch31_lab.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES desk_ch31_lab.users (user_id),
  title text NOT NULL,
  priority integer NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
  external_ref text UNIQUE,
  resolved_note text
);
INSERT INTO desk_ch31_lab.users (user_id, email) VALUES
  (1, 'alex@example.test'), (2, 'blair@example.test');
INSERT INTO desk_ch31_lab.tickets (ticket_id, owner_id, title)
VALUES (101, 1, 'Cannot sign in');
INSERT INTO desk_ch31_lab.tickets
  (ticket_id, owner_id, title, priority, external_ref, resolved_note)
VALUES (102, 1, 'Invoice missing', 1, 'EXT-102', 'Invoice sent');
INSERT INTO desk_ch31_lab.tickets (ticket_id, owner_id, title, priority)
VALUES (103, 2, 'Change email', 3);

-- Deliberately broken teaching fixture: no owner foreign key.
CREATE TABLE desk_ch30_lab.users (
  user_id integer PRIMARY KEY,
  email text NOT NULL
);

CREATE TABLE desk_ch30_lab.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  title text NOT NULL
);

INSERT INTO desk_ch30_lab.users (user_id, email) VALUES
  (1, 'alex@example.test'),
  (2, 'blair@example.test');

INSERT INTO desk_ch30_lab.tickets (ticket_id, owner_id, title) VALUES
  (101, 1, 'Cannot sign in'),
  (102, 1, 'Invoice missing'),
  (103, 2, 'Change email');

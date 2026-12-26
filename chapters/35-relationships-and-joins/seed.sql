-- The checker creates desk_ch35_lab and owns BEGIN/ROLLBACK.
CREATE TABLE desk_ch35_lab.users (
  user_id integer PRIMARY KEY,
  email text NOT NULL UNIQUE
);
CREATE TABLE desk_ch35_lab.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES desk_ch35_lab.users (user_id),
  title text NOT NULL
);
CREATE TABLE desk_ch35_lab.tags (
  tag_id integer PRIMARY KEY,
  name text NOT NULL UNIQUE
);
CREATE TABLE desk_ch35_lab.ticket_tags (
  ticket_id integer NOT NULL REFERENCES desk_ch35_lab.tickets (ticket_id),
  tag_id integer NOT NULL REFERENCES desk_ch35_lab.tags (tag_id),
  PRIMARY KEY (ticket_id, tag_id)
);

INSERT INTO desk_ch35_lab.users (user_id, email) VALUES
  (1, 'alex@example.test'), (2, 'blair@example.test'),
  (3, 'casey@example.test');
INSERT INTO desk_ch35_lab.tickets (ticket_id, owner_id, title) VALUES
  (101, 1, 'Cannot sign in'), (102, 1, 'Invoice question'),
  (103, 2, 'Private billing request'), (104, 1, 'Change email'),
  (105, 1, 'Reset account'), (106, 2, 'Private untagged request');
INSERT INTO desk_ch35_lab.tags (tag_id, name) VALUES
  (1, 'billing'), (2, 'urgent'), (3, 'onboarding');
INSERT INTO desk_ch35_lab.ticket_tags (ticket_id, tag_id) VALUES
  (101, 1), (101, 2), (102, 1), (103, 1), (103, 2), (105, 2);

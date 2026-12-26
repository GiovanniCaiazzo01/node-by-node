-- Owner 3 has exactly three tickets, all in progress.
CREATE TABLE desk_ch36_lab.users (
  user_id integer PRIMARY KEY,
  email text NOT NULL UNIQUE
);
CREATE TABLE desk_ch36_lab.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES desk_ch36_lab.users (user_id),
  title text NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved')),
  priority integer NOT NULL CHECK (priority BETWEEN 1 AND 3)
);
CREATE TABLE desk_ch36_lab.tags (
  tag_id integer PRIMARY KEY,
  name text NOT NULL UNIQUE
);
CREATE TABLE desk_ch36_lab.ticket_tags (
  ticket_id integer NOT NULL REFERENCES desk_ch36_lab.tickets (ticket_id),
  tag_id integer NOT NULL REFERENCES desk_ch36_lab.tags (tag_id),
  PRIMARY KEY (ticket_id, tag_id)
);
INSERT INTO desk_ch36_lab.users (user_id, email) VALUES
  (1, 'alex@example.test'), (2, 'blair@example.test'), (3, 'casey@example.test');
INSERT INTO desk_ch36_lab.tickets (ticket_id, owner_id, title, status, priority) VALUES
  (101, 1, 'Cannot sign in', 'open', 1),
  (102, 1, 'Invoice question', 'resolved', 1),
  (103, 1, 'Change email', 'open', 2),
  (104, 1, 'Payment review', 'in_progress', 2),
  (105, 2, 'Private request', 'open', 3),
  (106, 2, 'Closed private request', 'resolved', 3),
  (107, 3, 'Update profile', 'in_progress', 2),
  (108, 3, 'Check refund', 'in_progress', 2),
  (109, 3, 'Export receipts', 'in_progress', 2);
INSERT INTO desk_ch36_lab.tags (tag_id, name) VALUES
  (1, 'urgent'), (2, 'billing');
INSERT INTO desk_ch36_lab.ticket_tags (ticket_id, tag_id) VALUES
  (101, 1), (102, 1), (102, 2), (104, 2), (105, 1), (106, 2);

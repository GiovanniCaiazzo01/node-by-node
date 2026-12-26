-- Use only a disposable PostgreSQL 18 training database.
BEGIN;
CREATE SCHEMA desk_ch36_demo;
CREATE TABLE desk_ch36_demo.users (
  user_id integer PRIMARY KEY,
  email text NOT NULL UNIQUE
);
CREATE TABLE desk_ch36_demo.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES desk_ch36_demo.users (user_id),
  title text NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved')),
  priority integer NOT NULL CHECK (priority BETWEEN 1 AND 3)
);
CREATE TABLE desk_ch36_demo.tags (
  tag_id integer PRIMARY KEY,
  name text NOT NULL UNIQUE
);
CREATE TABLE desk_ch36_demo.ticket_tags (
  ticket_id integer NOT NULL REFERENCES desk_ch36_demo.tickets (ticket_id),
  tag_id integer NOT NULL REFERENCES desk_ch36_demo.tags (tag_id),
  PRIMARY KEY (ticket_id, tag_id)
);
INSERT INTO desk_ch36_demo.users (user_id, email) VALUES
  (1, 'alex@example.test'), (2, 'blair@example.test');
INSERT INTO desk_ch36_demo.tickets (ticket_id, owner_id, title, status, priority) VALUES
  (101, 1, 'Cannot sign in', 'open', 1),
  (102, 1, 'Invoice question', 'resolved', 1),
  (103, 1, 'Change email', 'open', 2),
  (104, 1, 'Payment review', 'in_progress', 2),
  (105, 2, 'Private request', 'open', 3),
  (106, 2, 'Closed private request', 'resolved', 3);
INSERT INTO desk_ch36_demo.tags (tag_id, name) VALUES
  (1, 'urgent'), (2, 'billing');
INSERT INTO desk_ch36_demo.ticket_tags (ticket_id, tag_id) VALUES
  (101, 1), (102, 1), (102, 2), (104, 2), (105, 1), (106, 2);

-- Counts and average priority, once per owner.
SELECT owner_id, COUNT(*) AS tickets, ROUND(AVG(priority), 1) AS mean_priority
FROM desk_ch36_demo.tickets GROUP BY owner_id ORDER BY owner_id;

-- WHERE removes input rows, but FILTER counts each status within a group.
SELECT owner_id,
       COUNT(*) FILTER (WHERE status = 'open') AS open_tickets,
       COUNT(*) FILTER (WHERE status = 'resolved') AS resolved_tickets
FROM desk_ch36_demo.tickets GROUP BY owner_id ORDER BY owner_id;

-- Only groups with at least three tickets.
SELECT owner_id, COUNT(*) AS tickets
FROM desk_ch36_demo.tickets
GROUP BY owner_id HAVING COUNT(*) >= 3 ORDER BY owner_id;

-- JOIN multiplication: five joined rows, but four distinct tickets for owner 1.
SELECT COUNT(*) AS joined_rows, COUNT(DISTINCT t.ticket_id) AS distinct_tickets
FROM desk_ch36_demo.tickets AS t
LEFT JOIN desk_ch36_demo.ticket_tags AS tt ON tt.ticket_id = t.ticket_id
WHERE t.owner_id = 1;

-- Check whether a matching tag exists; do not multiply ticket rows.
SELECT t.ticket_id
FROM desk_ch36_demo.tickets AS t
WHERE t.owner_id = 1 AND EXISTS (
  SELECT 1 FROM desk_ch36_demo.ticket_tags AS tt
  JOIN desk_ch36_demo.tags AS g ON g.tag_id = tt.tag_id
  WHERE tt.ticket_id = t.ticket_id AND g.name = 'urgent'
)
ORDER BY t.ticket_id;

-- A scalar subquery finds the average for the same owner, not everyone.
SELECT ticket_id
FROM desk_ch36_demo.tickets
WHERE owner_id = 1 AND priority > (
  SELECT AVG(priority) FROM desk_ch36_demo.tickets WHERE owner_id = 1
)
ORDER BY ticket_id;
ROLLBACK;

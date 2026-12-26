-- Use only a disposable training database.
BEGIN;
CREATE SCHEMA desk_ch35_demo;
CREATE TABLE desk_ch35_demo.users (
  user_id integer PRIMARY KEY, email text NOT NULL UNIQUE
);
CREATE TABLE desk_ch35_demo.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES desk_ch35_demo.users (user_id),
  title text NOT NULL
);
CREATE TABLE desk_ch35_demo.tags (
  tag_id integer PRIMARY KEY, name text NOT NULL UNIQUE
);
CREATE TABLE desk_ch35_demo.ticket_tags (
  ticket_id integer NOT NULL REFERENCES desk_ch35_demo.tickets (ticket_id),
  tag_id integer NOT NULL REFERENCES desk_ch35_demo.tags (tag_id),
  PRIMARY KEY (ticket_id, tag_id)
);
INSERT INTO desk_ch35_demo.users (user_id, email) VALUES
  (1, 'alex@example.test'), (2, 'blair@example.test'), (3, 'casey@example.test');
INSERT INTO desk_ch35_demo.tickets (ticket_id, owner_id, title) VALUES
  (101, 1, 'Cannot sign in'), (102, 1, 'Invoice question'),
  (103, 2, 'Private billing request'), (104, 1, 'Change email');
INSERT INTO desk_ch35_demo.tags (tag_id, name) VALUES
  (1, 'billing'), (2, 'urgent'), (3, 'onboarding');
INSERT INTO desk_ch35_demo.ticket_tags (ticket_id, tag_id) VALUES
  (101, 1), (101, 2), (102, 1), (103, 1), (103, 2);

-- A required owner relationship: each ticket has one matching user.
SELECT 'owner' AS example, t.ticket_id, u.email
FROM desk_ch35_demo.tickets AS t
INNER JOIN desk_ch35_demo.users AS u ON u.user_id = t.owner_id
ORDER BY t.ticket_id;

-- Many-to-many: one row per tag; ticket 104 disappears under INNER JOIN.
SELECT 'inner_tags' AS example, t.ticket_id, g.name
FROM desk_ch35_demo.tickets AS t
INNER JOIN desk_ch35_demo.ticket_tags AS tt ON tt.ticket_id = t.ticket_id
INNER JOIN desk_ch35_demo.tags AS g ON g.tag_id = tt.tag_id
WHERE t.owner_id = 1
ORDER BY t.ticket_id, g.name;

-- LEFT JOIN retains the untagged ticket and fills right-side fields with NULL.
SELECT 'left_tags' AS example, t.ticket_id, COALESCE(g.name, '(none)') AS tag_name
FROM desk_ch35_demo.tickets AS t
LEFT JOIN desk_ch35_demo.ticket_tags AS tt ON tt.ticket_id = t.ticket_id
LEFT JOIN desk_ch35_demo.tags AS g ON g.tag_id = tt.tag_id
WHERE t.owner_id = 1
ORDER BY t.ticket_id, g.name NULLS LAST;

-- Matching the billing tag in ON preserves a "no" answer for ticket 104.
SELECT 'billing' AS example, t.ticket_id,
       CASE WHEN tt.ticket_id IS NULL THEN 'no' ELSE 'yes' END AS has_billing
FROM desk_ch35_demo.tickets AS t
LEFT JOIN desk_ch35_demo.ticket_tags AS tt
  ON tt.ticket_id = t.ticket_id AND tt.tag_id = 1
WHERE t.owner_id = 1
ORDER BY t.ticket_id;

-- A left join plus an IS NULL test locates tickets with no tag association.
SELECT 'untagged' AS example, t.ticket_id
FROM desk_ch35_demo.tickets AS t
LEFT JOIN desk_ch35_demo.ticket_tags AS tt ON tt.ticket_id = t.ticket_id
WHERE t.owner_id = 1 AND tt.ticket_id IS NULL
ORDER BY t.ticket_id;
ROLLBACK;

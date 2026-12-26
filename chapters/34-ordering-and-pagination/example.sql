-- This same-transaction illustration is not a concurrency benchmark.
BEGIN;
CREATE SCHEMA desk_ch34_demo;
CREATE TABLE desk_ch34_demo.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  title text NOT NULL,
  created_at timestamp NOT NULL,
  reviewed_at timestamp
);
INSERT INTO desk_ch34_demo.tickets
  (ticket_id, owner_id, title, created_at, reviewed_at)
VALUES
  (101, 1, 'Password reset',    '2026-10-05 09:00:00', NULL),
  (102, 1, 'Invoice missing',   '2026-10-05 09:00:00', '2026-10-06 11:00:00'),
  (103, 1, 'Cannot log in',     '2026-10-04 12:00:00', NULL),
  (104, 1, 'Update contact',    '2026-10-03 08:00:00', '2026-10-05 08:00:00'),
  (105, 1, 'Return request',    '2026-10-03 08:00:00', NULL),
  (106, 1, 'Resolved question', '2026-10-02 16:00:00', '2026-10-07 07:00:00'),
  (900, 2, 'Private ticket',    '2026-10-09 10:00:00', NULL);
SELECT 'first' AS page, ticket_id FROM desk_ch34_demo.tickets
WHERE owner_id = 1 ORDER BY created_at DESC, ticket_id DESC LIMIT 2;
SELECT 'offset_before' AS page, ticket_id FROM desk_ch34_demo.tickets
WHERE owner_id = 1 ORDER BY created_at DESC, ticket_id DESC LIMIT 2 OFFSET 2;
SELECT 'cursor_before' AS page, ticket_id FROM desk_ch34_demo.tickets
WHERE owner_id = 1
  AND (created_at, ticket_id) < (TIMESTAMP '2026-10-05 09:00:00', 101)
ORDER BY created_at DESC, ticket_id DESC LIMIT 2;
-- A newer ticket arrives ahead of the saved page boundary.
INSERT INTO desk_ch34_demo.tickets (ticket_id, owner_id, title, created_at)
VALUES (107, 1, 'New ticket', '2026-10-06 10:00:00');
SELECT 'offset_after' AS page, ticket_id FROM desk_ch34_demo.tickets
WHERE owner_id = 1 ORDER BY created_at DESC, ticket_id DESC LIMIT 2 OFFSET 2;
SELECT 'cursor_after' AS page, ticket_id FROM desk_ch34_demo.tickets
WHERE owner_id = 1
  AND (created_at, ticket_id) < (TIMESTAMP '2026-10-05 09:00:00', 101)
ORDER BY created_at DESC, ticket_id DESC LIMIT 2;
SELECT 'null_last' AS page, ticket_id FROM desk_ch34_demo.tickets
WHERE owner_id = 1 ORDER BY reviewed_at ASC NULLS LAST, ticket_id ASC LIMIT 4;
ROLLBACK;

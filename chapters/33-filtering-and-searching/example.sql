-- Run on the disposable Chapter 29 training database only.
BEGIN;
CREATE SCHEMA desk_ch33_demo;
CREATE TABLE desk_ch33_demo.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  title text NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved')),
  created_at timestamp without time zone NOT NULL,
  resolved_note text
);
INSERT INTO desk_ch33_demo.tickets
  (ticket_id, owner_id, title, status, created_at, resolved_note)
VALUES
  (101, 1, 'Password reset',  'open',        TIMESTAMP '2026-10-04 09:00:00', NULL),
  (102, 2, 'INVOICE missing', 'open',        TIMESTAMP '2026-10-05 10:00:00', NULL),
  (103, 1, 'invoice sent',   'resolved',    TIMESTAMP '2026-10-06 00:00:00', 'Sent'),
  (104, 1, 'Discount_100%', 'open',        TIMESTAMP '2026-10-05 16:00:00', NULL),
  (105, 2, 'Cannot sign in', 'in_progress', TIMESTAMP '2026-10-04 11:00:00', NULL);

SELECT 'GROUPED_OWNER_FILTER';
SELECT ticket_id FROM desk_ch33_demo.tickets
WHERE owner_id = 1 AND (status = 'open' OR status = 'in_progress')
ORDER BY ticket_id;

SELECT 'INCORRECT_UNGROUPED_FILTER';
-- This SELECT is deliberately incorrect: it reveals another owner's ticket.
SELECT ticket_id FROM desk_ch33_demo.tickets
WHERE owner_id = 1 AND status = 'open' OR status = 'in_progress'
ORDER BY ticket_id;

SELECT 'CASE_INSENSITIVE_INVOICE';
SELECT ticket_id FROM desk_ch33_demo.tickets
WHERE owner_id = 1 AND title ILIKE '%invoice%'
ORDER BY ticket_id;

SELECT 'HALF_OPEN_TIME_WINDOW';
SELECT ticket_id FROM desk_ch33_demo.tickets
WHERE owner_id = 1
  AND created_at >= TIMESTAMP '2026-10-04 00:00:00'
  AND created_at <  TIMESTAMP '2026-10-06 00:00:00'
ORDER BY ticket_id;

SELECT 'NULL_RESOLUTION_NOTES';
SELECT ticket_id FROM desk_ch33_demo.tickets
WHERE owner_id = 1 AND resolved_note IS NULL
ORDER BY ticket_id;

SELECT 'LITERAL_PERCENT';
SELECT ticket_id FROM desk_ch33_demo.tickets
WHERE owner_id = 1 AND title LIKE '%#%%' ESCAPE '#'
ORDER BY ticket_id;
ROLLBACK;

-- WRONG: timestamp-only cursor drops ticket 104, which ties with 105.
SELECT ticket_id FROM desk_ch34_lab.tickets WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC LIMIT 2;

SELECT ticket_id FROM desk_ch34_lab.tickets WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC LIMIT 2 OFFSET 2;

SELECT ticket_id FROM desk_ch34_lab.tickets WHERE owner_id = 1
  AND (created_at, ticket_id) < (TIMESTAMP '2026-10-05 09:00:00', 101)
ORDER BY created_at DESC, ticket_id DESC LIMIT 2;

SELECT ticket_id FROM desk_ch34_lab.tickets WHERE owner_id = 1
  AND created_at < TIMESTAMP '2026-10-03 08:00:00'
ORDER BY created_at DESC, ticket_id DESC LIMIT 2;

SELECT ticket_id FROM desk_ch34_lab.tickets WHERE owner_id = 1
ORDER BY reviewed_at ASC NULLS LAST, ticket_id ASC LIMIT 4;

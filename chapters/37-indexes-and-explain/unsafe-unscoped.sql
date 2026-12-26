-- Deliberately unsafe: a correct index does not imply correct authorization.
CREATE INDEX desk_ch37_owner_queue_idx
ON desk_ch37_lab.tickets (owner_id, created_at DESC, ticket_id DESC);

-- Missing owner filter leaks ticket 2400, which belongs to owner 2.
SELECT ticket_id
FROM desk_ch37_lab.tickets
ORDER BY created_at DESC, ticket_id DESC
LIMIT 3;

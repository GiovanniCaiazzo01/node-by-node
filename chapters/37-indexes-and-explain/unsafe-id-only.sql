-- Deliberately inadequate: duplicates the primary key's ticket ID index.
CREATE INDEX desk_ch37_owner_queue_idx
ON desk_ch37_lab.tickets (ticket_id);

-- Right rows, but not the requested owner-and-time index.
SELECT ticket_id
FROM desk_ch37_lab.tickets
WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC
LIMIT 3;

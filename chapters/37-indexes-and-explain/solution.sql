-- Create the B-tree index for this owner-scoped newest-first query.
CREATE INDEX desk_ch37_owner_queue_idx
ON desk_ch37_lab.tickets (owner_id, created_at DESC, ticket_id DESC);

-- The owner filter is essential for data isolation.
SELECT ticket_id
FROM desk_ch37_lab.tickets
WHERE owner_id = 1
ORDER BY created_at DESC, ticket_id DESC
LIMIT 3;

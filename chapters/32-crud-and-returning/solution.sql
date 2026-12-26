-- The checker owns the schema, seed row and transaction.
INSERT INTO desk_ch32_lab.tickets (ticket_id, owner_id, title)
VALUES (201, 1, 'Password reset') RETURNING ticket_id, status;
INSERT INTO desk_ch32_lab.tickets (ticket_id, owner_id, title)
VALUES (202, 2, 'Refund request') RETURNING ticket_id, status;
SELECT ticket_id, title, status FROM desk_ch32_lab.tickets
WHERE owner_id = 1 ORDER BY ticket_id;
UPDATE desk_ch32_lab.tickets SET status = 'in_progress'
WHERE ticket_id = 201 AND owner_id = 1 RETURNING ticket_id, status;
-- A wrong owner must not affect a ticket.
UPDATE desk_ch32_lab.tickets SET status = 'resolved'
WHERE ticket_id = 200 AND owner_id = 1 RETURNING ticket_id;
DELETE FROM desk_ch32_lab.tickets
WHERE ticket_id = 202 AND owner_id = 1 RETURNING ticket_id;
DELETE FROM desk_ch32_lab.tickets
WHERE ticket_id = 202 AND owner_id = 2 RETURNING ticket_id;

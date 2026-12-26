-- Intentionally broken: touching the other owner's ticket.
SAVEPOINT before_attempt;
UPDATE desk_ch38_lab.tickets SET revision = revision + 1
WHERE ticket_id = 102 RETURNING ticket_id, revision;
ROLLBACK TO SAVEPOINT before_attempt;
SELECT revision FROM desk_ch38_lab.tickets WHERE ticket_id = 101;
UPDATE desk_ch38_lab.tickets SET revision = revision + 1
WHERE ticket_id = 102 RETURNING ticket_id, revision;
UPDATE desk_ch38_lab.tickets SET revision = revision + 1
WHERE ticket_id = 101 AND owner_id = 1 AND revision = 0 RETURNING ticket_id, revision;
SELECT ticket_id, revision FROM desk_ch38_lab.tickets WHERE ticket_id = 101;

-- Tentative write; do not commit it.
SAVEPOINT before_attempt;
UPDATE desk_ch38_lab.tickets SET revision = revision + 1
WHERE ticket_id = 101 AND owner_id = 1
RETURNING ticket_id, revision;
ROLLBACK TO SAVEPOINT before_attempt;
SELECT revision FROM desk_ch38_lab.tickets WHERE ticket_id = 101;

-- Accept one change if nobody else has changed the expected revision.
UPDATE desk_ch38_lab.tickets SET revision = revision + 1
WHERE ticket_id = 101 AND owner_id = 1 AND revision = 0
RETURNING ticket_id, revision;
-- The same expected revision is now stale; it must update zero rows.
UPDATE desk_ch38_lab.tickets SET revision = revision + 1
WHERE ticket_id = 101 AND owner_id = 1 AND revision = 0
RETURNING ticket_id, revision;
SELECT ticket_id, revision FROM desk_ch38_lab.tickets WHERE ticket_id = 101;

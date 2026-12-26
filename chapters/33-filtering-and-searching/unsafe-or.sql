-- Deliberately incorrect: AND takes precedence over OR.
-- Task 1 includes another owner's in-progress ticket (108).
SELECT ticket_id FROM desk_ch33_lab.tickets
WHERE owner_id = 1 AND status = 'open' OR status = 'in_progress'
ORDER BY ticket_id;

SELECT ticket_id FROM desk_ch33_lab.tickets
WHERE owner_id = 1 AND title ILIKE '%invoice%'
ORDER BY ticket_id;

SELECT ticket_id FROM desk_ch33_lab.tickets
WHERE owner_id = 1
  AND created_at >= TIMESTAMP '2026-10-04 00:00:00'
  AND created_at <  TIMESTAMP '2026-10-06 00:00:00'
ORDER BY ticket_id;

SELECT ticket_id FROM desk_ch33_lab.tickets
WHERE owner_id = 1 AND status = 'resolved' AND resolved_note IS NULL
ORDER BY ticket_id;

SELECT ticket_id FROM desk_ch33_lab.tickets
WHERE owner_id = 1 AND title LIKE '%#%%' ESCAPE '#'
ORDER BY ticket_id;

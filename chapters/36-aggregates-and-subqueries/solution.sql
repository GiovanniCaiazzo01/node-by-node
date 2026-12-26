-- 1. Administrative count: one row per owner.
SELECT owner_id, COUNT(*) AS ticket_count
FROM desk_ch36_lab.tickets
GROUP BY owner_id
ORDER BY owner_id;

-- 2. Conditional counts, without discarding other ticket statuses.
SELECT owner_id,
       COUNT(*) FILTER (WHERE status = 'open') AS open_count,
       COUNT(*) FILTER (WHERE status = 'resolved') AS resolved_count
FROM desk_ch36_lab.tickets
GROUP BY owner_id
ORDER BY owner_id;

-- 3. HAVING filters groups, not individual tickets.
SELECT owner_id, COUNT(*) AS ticket_count
FROM desk_ch36_lab.tickets
GROUP BY owner_id
HAVING COUNT(*) >= 3
ORDER BY owner_id;

-- 4. A tagged ticket can appear twice after a join.
SELECT COUNT(*) AS joined_rows,
       COUNT(DISTINCT t.ticket_id) AS distinct_tickets
FROM desk_ch36_lab.tickets AS t
LEFT JOIN desk_ch36_lab.ticket_tags AS tt ON tt.ticket_id = t.ticket_id
WHERE t.owner_id = 1;

-- 5. EXISTS tests the presence of an urgent tag without duplicating tickets.
SELECT t.ticket_id
FROM desk_ch36_lab.tickets AS t
WHERE t.owner_id = 1
  AND EXISTS (
    SELECT 1
    FROM desk_ch36_lab.ticket_tags AS tt
    INNER JOIN desk_ch36_lab.tags AS g ON g.tag_id = tt.tag_id
    WHERE tt.ticket_id = t.ticket_id AND g.name = 'urgent'
  )
ORDER BY t.ticket_id;

-- 6. The scalar subquery computes this owner's average priority.
SELECT t.ticket_id
FROM desk_ch36_lab.tickets AS t
WHERE t.owner_id = 1
  AND t.priority > (
    SELECT AVG(t2.priority)
    FROM desk_ch36_lab.tickets AS t2
    WHERE t2.owner_id = 1
  )
ORDER BY t.ticket_id;

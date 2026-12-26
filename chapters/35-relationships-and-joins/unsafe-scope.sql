-- 1. One-to-many: owner 1's tickets with their email.
SELECT t.ticket_id, u.email
FROM desk_ch35_lab.tickets AS t
INNER JOIN desk_ch35_lab.users AS u ON u.user_id = t.owner_id
WHERE t.owner_id = 1
ORDER BY t.ticket_id;

-- 2. Optional many-to-many tags, preserving the untagged ticket.
SELECT t.ticket_id, COALESCE(g.name, '(none)') AS tag_name
FROM desk_ch35_lab.tickets AS t
LEFT JOIN desk_ch35_lab.ticket_tags AS tt ON tt.ticket_id = t.ticket_id
LEFT JOIN desk_ch35_lab.tags AS g ON g.tag_id = tt.tag_id
WHERE t.owner_id = 1
ORDER BY t.ticket_id, g.name NULLS LAST;

-- 3. INCORRECT: the owner filter was omitted, revealing ticket 103.
SELECT t.ticket_id
FROM desk_ch35_lab.tickets AS t
INNER JOIN desk_ch35_lab.ticket_tags AS tt ON tt.ticket_id = t.ticket_id
INNER JOIN desk_ch35_lab.tags AS g ON g.tag_id = tt.tag_id
WHERE g.name = 'billing'
ORDER BY t.ticket_id;

-- 4. A yes/no billing tag, one row per user 1 ticket.
SELECT t.ticket_id,
       CASE WHEN tt.ticket_id IS NULL THEN 'no' ELSE 'yes' END AS has_billing
FROM desk_ch35_lab.tickets AS t
LEFT JOIN desk_ch35_lab.ticket_tags AS tt
  ON tt.ticket_id = t.ticket_id AND tt.tag_id = 1
WHERE t.owner_id = 1
ORDER BY t.ticket_id;

-- 5. User 1 tickets without any tag links.
SELECT t.ticket_id
FROM desk_ch35_lab.tickets AS t
LEFT JOIN desk_ch35_lab.ticket_tags AS tt ON tt.ticket_id = t.ticket_id
WHERE t.owner_id = 1 AND tt.ticket_id IS NULL
ORDER BY t.ticket_id;

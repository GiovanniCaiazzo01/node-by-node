-- Deliberately wrong: it seems repeatable, but it changes an existing row.
INSERT INTO lab_marker (id, note)
VALUES (2, 'My lab row survives')
ON CONFLICT (id) DO UPDATE SET note = EXCLUDED.note;

SELECT id, note FROM lab_marker WHERE id = 2;

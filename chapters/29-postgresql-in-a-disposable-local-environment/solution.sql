INSERT INTO lab_marker (id, note)
VALUES (2, 'My lab row survives')
ON CONFLICT (id) DO NOTHING;

SELECT id, note FROM lab_marker WHERE id = 2;

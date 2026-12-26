-- A tiny marker, not yet the support-desk schema.
-- The primary key prevents a second marker with the same ID.
CREATE TABLE IF NOT EXISTS lab_marker (
  id integer PRIMARY KEY,
  note text NOT NULL
);

-- Running this file twice will not overwrite the existing marker.
INSERT INTO lab_marker (id, note)
VALUES (1, 'The volume keeps this row')
ON CONFLICT (id) DO NOTHING;

-- WRONG: a generic default loses old high/low urgency distinctions.
ALTER TABLE desk_ch40_lab.tickets ADD COLUMN priority integer NOT NULL DEFAULT 2;
ALTER TABLE desk_ch40_lab.tickets
  ADD CONSTRAINT priority_range CHECK (priority BETWEEN 1 AND 3);
INSERT INTO desk_ch40_lab.schema_migrations (version) VALUES (2);

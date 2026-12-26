-- WRONG: the structure changes but the version record stays at 1.
ALTER TABLE desk_ch40_lab.tickets ADD COLUMN priority integer;
UPDATE desk_ch40_lab.tickets SET priority = CASE urgency
  WHEN 'high' THEN 1
  WHEN 'normal' THEN 2
  WHEN 'low' THEN 3
END;
ALTER TABLE desk_ch40_lab.tickets ALTER COLUMN priority SET DEFAULT 2;
ALTER TABLE desk_ch40_lab.tickets
  ADD CONSTRAINT priority_range CHECK (priority BETWEEN 1 AND 3) NOT VALID;
ALTER TABLE desk_ch40_lab.tickets VALIDATE CONSTRAINT priority_range;
ALTER TABLE desk_ch40_lab.tickets ALTER COLUMN priority SET NOT NULL;

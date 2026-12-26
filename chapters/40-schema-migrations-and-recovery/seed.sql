-- The verifier starts a transaction and creates desk_ch40_lab first.
CREATE TABLE desk_ch40_lab.schema_migrations (
  version integer PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE desk_ch40_lab.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  title text NOT NULL,
  urgency text NOT NULL CHECK (urgency IN ('high', 'normal', 'low'))
);
INSERT INTO desk_ch40_lab.tickets (ticket_id, owner_id, title, urgency) VALUES
  (101, 1, 'Cannot sign in', 'high'),
  (102, 1, 'Invoice missing', 'normal'),
  (103, 2, 'Change email', 'low');
INSERT INTO desk_ch40_lab.schema_migrations (version) VALUES (1);

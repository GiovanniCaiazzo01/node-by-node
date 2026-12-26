-- Disposable Chapter 47 fixture only: no CREATE IF NOT EXISTS, no pre-existing schema deletion.
CREATE SCHEMA desk_ch47_lab;
CREATE TABLE desk_ch47_lab.tickets (
  id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  title text NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved'))
);
CREATE TABLE desk_ch47_lab.ticket_events (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id integer NOT NULL REFERENCES desk_ch47_lab.tickets(id),
  old_status text NOT NULL,
  new_status text NOT NULL CHECK (new_status IN ('in_progress', 'resolved'))
);
INSERT INTO desk_ch47_lab.tickets (id, owner_id, title, status) VALUES
  (101, 1, 'Printer offline', 'open'),
  (102, 1, 'Email issue', 'open'),
  (103, 2, 'Private payroll question', 'open');

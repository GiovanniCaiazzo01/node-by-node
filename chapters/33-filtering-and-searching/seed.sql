-- The checker creates desk_ch33_lab; insert fixed teaching data.
CREATE TABLE desk_ch33_lab.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  title text NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved')),
  created_at timestamp without time zone NOT NULL,
  resolved_note text
);
INSERT INTO desk_ch33_lab.tickets
  (ticket_id, owner_id, title, status, created_at, resolved_note)
VALUES
  (101, 1, 'Password reset',     'open',        TIMESTAMP '2026-10-01 09:00:00', NULL),
  (102, 1, 'invoice missing',    'resolved',    TIMESTAMP '2026-10-02 12:30:00', 'Sent invoice'),
  (103, 2, 'Invoice request',    'open',        TIMESTAMP '2026-10-03 18:00:00', NULL),
  (104, 1, 'INVOICE follow-up',  'in_progress', TIMESTAMP '2026-10-04 08:00:00', NULL),
  (105, 2, 'Reset 2FA',         'resolved',    TIMESTAMP '2026-10-04 17:30:00', 'Done'),
  (106, 1, 'Discount_100%',    'open',        TIMESTAMP '2026-10-05 10:00:00', NULL),
  (107, 1, 'Invoice copy',     'open',        TIMESTAMP '2026-10-06 00:00:00', NULL),
  (108, 2, 'Urgent invoice',   'in_progress', TIMESTAMP '2026-10-05 23:59:00', NULL),
  (109, 1, 'Invoice duplicate','resolved',    TIMESTAMP '2026-10-07 11:00:00', NULL);

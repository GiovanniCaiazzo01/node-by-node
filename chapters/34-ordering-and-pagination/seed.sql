-- The checker creates desk_ch34_lab before loading these trusted fixtures.
CREATE TABLE desk_ch34_lab.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  title text NOT NULL,
  created_at timestamp NOT NULL,
  reviewed_at timestamp
);
INSERT INTO desk_ch34_lab.tickets
  (ticket_id, owner_id, title, created_at, reviewed_at)
VALUES
  (101, 1, 'Password reset',    '2026-10-05 09:00:00', NULL),
  (102, 1, 'Invoice missing',   '2026-10-05 09:00:00', '2026-10-06 11:00:00'),
  (103, 1, 'Cannot log in',     '2026-10-04 12:00:00', NULL),
  (104, 1, 'Update contact',    '2026-10-03 08:00:00', '2026-10-05 08:00:00'),
  (105, 1, 'Return request',    '2026-10-03 08:00:00', NULL),
  (106, 1, 'Resolved question', '2026-10-02 16:00:00', '2026-10-07 07:00:00'),
  (900, 2, 'Private ticket',    '2026-10-09 10:00:00', NULL),
  (901, 2, 'Private follow-up', '2026-10-03 08:00:00', '2026-10-04 08:00:00'),
  (902, 2, 'Private request',   '2026-10-03 07:00:00', NULL);

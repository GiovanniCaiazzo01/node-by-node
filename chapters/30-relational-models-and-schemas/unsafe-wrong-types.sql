-- Deliberately incorrect lab types: valid sample rows and keys are not enough.
-- The lab requires integer identifiers and text for email/title, not bigint/varchar.
CREATE TABLE desk_ch30_lab.users (
  user_id bigint PRIMARY KEY,
  email varchar(200) NOT NULL
);

CREATE TABLE desk_ch30_lab.tickets (
  ticket_id bigint PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES desk_ch30_lab.users (user_id),
  title varchar(200) NOT NULL
);

INSERT INTO desk_ch30_lab.users (user_id, email) VALUES
  (1, 'alex@example.test'),
  (2, 'blair@example.test');

INSERT INTO desk_ch30_lab.tickets (ticket_id, owner_id, title) VALUES
  (101, 1, 'Cannot sign in'),
  (102, 1, 'Invoice missing'),
  (103, 2, 'Change email');

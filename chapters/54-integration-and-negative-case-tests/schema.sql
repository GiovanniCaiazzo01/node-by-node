-- Only run after the Chapter 54 checker creates its private disposable schema.
CREATE TABLE desk_ch54_lab.accounts (
  id integer PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('user', 'admin'))
);
CREATE TABLE desk_ch54_lab.sessions (
  token_digest text PRIMARY KEY CHECK (token_digest ~ '^[0-9a-f]{64}$'),
  account_id integer NOT NULL REFERENCES desk_ch54_lab.accounts (id),
  expires_at timestamptz NOT NULL
);
CREATE TABLE desk_ch54_lab.tickets (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES desk_ch54_lab.accounts (id),
  title text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved')),
  internal_note text NOT NULL DEFAULT ''
);

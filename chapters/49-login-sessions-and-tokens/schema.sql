-- Chapter 49 uses a separate disposable schema; never run on a real user database.
CREATE SCHEMA desk_ch49_lab;
CREATE TABLE desk_ch49_lab.users (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL
);
CREATE TABLE desk_ch49_lab.sessions (
  token_digest text PRIMARY KEY CHECK (token_digest ~ '^[0-9a-f]{64}$'),
  user_id integer NOT NULL REFERENCES desk_ch49_lab.users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

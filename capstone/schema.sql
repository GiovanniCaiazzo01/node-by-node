BEGIN;
CREATE SCHEMA support_desk;

CREATE TABLE support_desk.accounts (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'))
);

CREATE TABLE support_desk.sessions (
  token_digest text PRIMARY KEY CHECK (token_digest ~ '^[0-9a-f]{64}$'),
  account_id integer NOT NULL REFERENCES support_desk.accounts(id),
  expires_at timestamptz NOT NULL
);

CREATE TABLE support_desk.tickets (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES support_desk.accounts(id),
  title text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tickets_owner_id_idx ON support_desk.tickets (owner_id, id);

CREATE FUNCTION support_desk.touch_ticket() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;
CREATE TRIGGER tickets_updated_at BEFORE UPDATE ON support_desk.tickets
  FOR EACH ROW EXECUTE FUNCTION support_desk.touch_ticket();

-- The event can outlive the ticket, for example when the owner later deletes it.
CREATE TABLE support_desk.outbox (
  event_id text PRIMARY KEY,
  owner_id integer NOT NULL,
  ticket_id integer NOT NULL,
  status text NOT NULL CHECK (status IN ('in_progress', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 6),
  claim_token uuid,
  claim_until timestamptz,
  published_at timestamptz,
  CHECK ((claim_token IS NULL) = (claim_until IS NULL))
);
CREATE INDEX outbox_pending_idx ON support_desk.outbox (next_attempt_at, event_id)
  WHERE published_at IS NULL;

-- One inserted row is one simulated sender effect. No actual notice is sent.
CREATE TABLE support_desk.delivery_receipts (
  event_id text PRIMARY KEY REFERENCES support_desk.outbox(event_id),
  owner_id integer NOT NULL,
  ticket_id integer NOT NULL,
  status text NOT NULL CHECK (status IN ('in_progress', 'resolved')),
  delivered_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 1
);
COMMIT;

CREATE SCHEMA desk_ch64_lab;

CREATE TABLE desk_ch64_lab.tickets (
  id integer PRIMARY KEY,
  owner_id integer NOT NULL
);

CREATE TABLE desk_ch64_lab.attachment_operations (
  public_id text PRIMARY KEY,
  ticket_id integer NOT NULL REFERENCES desk_ch64_lab.tickets(id),
  state text NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'attached', 'cleanup_required', 'cleaned')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (public_id, ticket_id)
);

CREATE TABLE desk_ch64_lab.attachments (
  public_id text PRIMARY KEY,
  ticket_id integer NOT NULL,
  asset_id text NOT NULL UNIQUE,
  resource_type text NOT NULL CHECK (resource_type = 'image'),
  delivery_type text NOT NULL CHECK (delivery_type = 'authenticated'),
  bytes bigint NOT NULL CHECK (bytes > 0),
  FOREIGN KEY (public_id, ticket_id) REFERENCES desk_ch64_lab.attachment_operations(public_id, ticket_id)
);

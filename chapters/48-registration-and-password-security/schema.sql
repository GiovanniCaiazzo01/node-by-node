-- Disposable Chapter 48 fixture. Never run against a real user database.
CREATE SCHEMA desk_ch48_lab;
CREATE TABLE desk_ch48_lab.users (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

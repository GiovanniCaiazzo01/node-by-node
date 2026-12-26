#!/bin/sh
# Run only trusted SQL against a disposable PostgreSQL training database.
set -eu
cd "$(dirname "$0")"
if [ "$#" -gt 1 ]; then
  printf 'Usage: sh verify.sh [answer.sql]\n' >&2
  exit 2
fi
candidate=solution.sql
if [ "$#" -eq 1 ]; then candidate=$1; fi
case "$candidate" in
  ''|.*|*..*|*[!a-zA-Z0-9_.-]*) printf 'Invalid filename\n' >&2; exit 2 ;;
  *.sql) ;;
  *) printf 'Expected a .sql filename\n' >&2; exit 2 ;;
esac
if [ ! -f "$candidate" ] || [ -L "$candidate" ] || [ ! -s "$candidate" ]; then
  printf 'Missing or invalid answer file\n' >&2
  exit 2
fi
if [ ! -s assertions.sql ] || [ -L assertions.sql ]; then
  printf 'Missing SQL assertions\n' >&2
  exit 2
fi
. ../30-relational-models-and-schemas/verify-sql.sh
require_training_database

if output=$(
  {
    cat <<'SQL'
BEGIN;
SET LOCAL statement_timeout = '5000ms';
SET LOCAL lock_timeout = '2000ms';
CREATE SCHEMA desk_ch32_lab;
CREATE TABLE desk_ch32_lab.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved'))
);
INSERT INTO desk_ch32_lab.tickets (ticket_id, owner_id, title)
VALUES (200, 3, 'Existing queue ticket');
SQL
    cat "$candidate"
    printf '\n'
    cat assertions.sql
    cat <<'SQL'
ROLLBACK;
DO $ch32_cleanup$
BEGIN
  IF to_regnamespace('desk_ch32_lab') IS NOT NULL THEN
    RAISE EXCEPTION 'lab schema survived rollback';
  END IF;
END;
$ch32_cleanup$;
SELECT 'CH32_CLEANUP_CONFIRMED';
SQL
  } | training_psql_with_diagnostics -f -
); then
  expected=$(cat <<'ROWS'
201|open
202|open
201|Password reset|open
201|in_progress
202
CH32_ASSERTIONS_PASSED
CH32_CLEANUP_CONFIRMED
ROWS
)
  if [ "$output" = "$expected" ]; then
    printf 'PASS: CRUD rows, protected state and rollback cleanup.\n'
  else
    printf 'FAIL: expected result rows or verification markers missing. Set VERIFY_SQL_DEBUG=1 to compare rows.\n' >&2
    show_training_sql_rows "$expected" "$output"
    exit 1
  fi
else
  report_training_sql_failure "$?"
fi

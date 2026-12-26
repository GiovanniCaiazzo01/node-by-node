#!/bin/sh
# Trusted SQL files only. Requires the disposable Chapter 29 database.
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
  *) printf 'Expected a .sql file\n' >&2; exit 2 ;;
esac
if [ ! -f "$candidate" ] || [ -L "$candidate" ] || [ ! -s "$candidate" ]; then
  printf 'Missing or invalid answer file\n' >&2
  exit 2
fi
if [ ! -f assertions.sql ] || [ -L assertions.sql ] || [ ! -s assertions.sql ]; then
  printf 'Missing checker assertions\n' >&2
  exit 2
fi
# The transaction and cleanup markers must arrive in order.
. ../30-relational-models-and-schemas/verify-sql.sh
require_training_database

check_case() {
  target_owner=$1
  final_revision=$2
  expected=$(printf '%s\n' "$3" CH38_ASSERTIONS_PASSED CH38_CLEANUP_CONFIRMED)

  if output=$(
    {
      cat <<'SQL'
BEGIN;
SET LOCAL statement_timeout = '10000ms';
SET LOCAL lock_timeout = '2000ms';
CREATE SCHEMA desk_ch38_lab;
CREATE TABLE desk_ch38_lab.tickets (
  ticket_id integer PRIMARY KEY,
  owner_id integer NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  status text NOT NULL DEFAULT 'open'
);
INSERT INTO desk_ch38_lab.tickets (ticket_id, owner_id, revision, status)
VALUES (101, :target_owner, 0, 'open'), (102, 2, 5, 'open'), (103, 1, 0, 'open');
SQL
      cat "$candidate"
      printf '\n'
      cat assertions.sql
      cat <<'SQL'
ROLLBACK;
DO $ch38_cleanup$
BEGIN
  IF to_regnamespace('desk_ch38_lab') IS NOT NULL THEN
    RAISE EXCEPTION 'lab schema survived rollback';
  END IF;
END;
$ch38_cleanup$;
SELECT 'CH38_CLEANUP_CONFIRMED';
SQL
    } | training_psql_with_diagnostics \
      -v target_owner="$target_owner" -v final_revision="$final_revision" -f -
  ); then
    if [ "$output" != "$expected" ]; then
      printf 'FAIL: incorrect SQL rows or markers with ticket 101 owned by user %s. Set VERIFY_SQL_DEBUG=1 to compare rows.\n' "$target_owner" >&2
      show_training_sql_rows "$expected" "$output"
      exit 1
    fi
  else
    report_training_sql_failure "$?"
  fi
}

check_case 1 1 '101|1
0
101|1
101|1'
check_case 2 0 '0
101|0'
printf 'PASS: savepoint, revision guard, owner scope, final state and rollback cleanup.\n'

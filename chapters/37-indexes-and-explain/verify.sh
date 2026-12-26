#!/bin/sh
# Trusted exercise files only. Use a disposable PostgreSQL training database.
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
for required in seed.sql assertions.sql; do
  if [ ! -f "$required" ] || [ -L "$required" ] || [ ! -s "$required" ]; then
    printf 'Missing or invalid checker SQL\n' >&2
    exit 2
  fi
done
. ../30-relational-models-and-schemas/verify-sql.sh
require_training_database

if output=$(
  {
    cat <<'SQL'
BEGIN;
SET LOCAL statement_timeout = '10000ms';
SET LOCAL lock_timeout = '2000ms';
CREATE SCHEMA desk_ch37_lab;
SQL
    cat seed.sql
    printf '\n'
    cat "$candidate"
    printf '\n'
    cat assertions.sql
    cat <<'SQL'
ROLLBACK;
DO $ch37_cleanup$
BEGIN
  IF to_regnamespace('desk_ch37_lab') IS NOT NULL THEN
    RAISE EXCEPTION 'lab schema survived rollback';
  END IF;
END;
$ch37_cleanup$;
SELECT 'CH37_CLEANUP_CONFIRMED';
SQL
  } | training_psql_with_diagnostics -f -
); then
  expected=$(cat <<'ROWS'
2399
2398
2396
CH37_ASSERTIONS_PASSED
CH37_CLEANUP_CONFIRMED
ROWS
)
  if [ "$output" = "$expected" ]; then
    printf 'PASS: scoped top-three rows, index structure, unchanged seed and rollback cleanup.\n'
  else
    printf 'FAIL: wrong rows or verification markers. Set VERIFY_SQL_DEBUG=1 to compare rows.\n' >&2
    show_training_sql_rows "$expected" "$output"
    exit 1
  fi
else
  report_training_sql_failure "$?"
fi

#!/bin/sh
# Trusted exercises only, against the disposable Chapter 29 database.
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
SET LOCAL statement_timeout = '5000ms';
SET LOCAL lock_timeout = '2000ms';
CREATE SCHEMA desk_ch36_lab;
SQL
    cat seed.sql
    printf '\n'
    cat "$candidate"
    printf '\n'
    cat assertions.sql
    cat <<'SQL'
ROLLBACK;
DO $ch36_cleanup$
BEGIN
  IF to_regnamespace('desk_ch36_lab') IS NOT NULL THEN
    RAISE EXCEPTION 'lab schema survived rollback';
  END IF;
END;
$ch36_cleanup$;
SELECT 'CH36_CLEANUP_CONFIRMED';
SQL
  } | training_psql_with_diagnostics -f -
); then
  expected=$(cat <<'ROWS'
1|4
2|2
3|3
1|2|1
2|1|1
3|0|0
1|4
3|3
5|4
101
102
103
104
CH36_ASSERTIONS_PASSED
CH36_CLEANUP_CONFIRMED
ROWS
)
  if [ "$output" = "$expected" ]; then
    printf 'PASS: aggregates, scoped subqueries, unchanged seed and rollback cleanup.\n'
  else
    printf 'FAIL: wrong results or missing verification markers. Set VERIFY_SQL_DEBUG=1 to compare rows.\n' >&2
    show_training_sql_rows "$expected" "$output"
    exit 1
  fi
else
  report_training_sql_failure "$?"
fi

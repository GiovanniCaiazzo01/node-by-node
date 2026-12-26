#!/bin/sh
# Only for trusted SQL files and the disposable PostgreSQL training database.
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
CREATE SCHEMA desk_ch35_lab;
SQL
    cat seed.sql
    printf '\n'
    cat "$candidate"
    printf '\n'
    cat assertions.sql
    cat <<'SQL'
ROLLBACK;
DO $ch35_cleanup$
BEGIN
  IF to_regnamespace('desk_ch35_lab') IS NOT NULL THEN
    RAISE EXCEPTION 'lab schema survived rollback';
  END IF;
END;
$ch35_cleanup$;
SELECT 'CH35_CLEANUP_CONFIRMED';
SQL
  } | training_psql_with_diagnostics -f -
); then
  expected=$(cat <<'ROWS'
101|alex@example.test
102|alex@example.test
104|alex@example.test
105|alex@example.test
101|billing
101|urgent
102|billing
104|(none)
105|urgent
101
102
101|yes
102|yes
104|no
105|no
104
CH35_ASSERTIONS_PASSED
CH35_CLEANUP_CONFIRMED
ROWS
)
  if [ "$output" = "$expected" ]; then
    printf 'PASS: five join results, database constraints and rollback cleanup.\n'
  else
    printf 'FAIL: unexpected rows or verification markers. Set VERIFY_SQL_DEBUG=1 to compare rows.\n' >&2
    show_training_sql_rows "$expected" "$output"
    exit 1
  fi
else
  report_training_sql_failure "$?"
fi

#!/bin/sh
# Use only with trusted SQL on the disposable Chapter 29 database.
set -eu
cd "$(dirname "$0")"
if [ "$#" -gt 1 ]; then
  printf 'Usage: sh verify.sh [answer.sql]\n' >&2
  exit 2
fi
candidate=${1:-solution.sql}
case "$candidate" in
  ''|.*|*..*|*[!a-zA-Z0-9_.-]*) printf 'Invalid filename\n' >&2; exit 2 ;;
  *.sql) ;;
  *) printf 'Expected a .sql filename\n' >&2; exit 2 ;;
esac
if [ ! -f "$candidate" ] || [ -L "$candidate" ] || [ ! -s "$candidate" ]; then
  printf 'Missing or invalid answer file\n' >&2
  exit 2
fi
if [ ! -f assertions.sql ] || [ ! -s assertions.sql ]; then
  printf 'Missing SQL assertions\n' >&2
  exit 2
fi

# Only an actual completed psql session may report both markers. An early
# psql exit or a failed post-rollback schema check must never appear to pass.
. ../30-relational-models-and-schemas/verify-sql.sh
require_training_database

if output=$(
  {
    printf 'BEGIN;\nCREATE SCHEMA desk_ch31_lab;\n'
    cat "$candidate"
    printf '\n'
    cat assertions.sql
    cat <<'SQL'
ROLLBACK;
DO $ch31_cleanup$
BEGIN
  IF to_regnamespace('desk_ch31_lab') IS NOT NULL THEN
    RAISE EXCEPTION 'lab schema survived rollback';
  END IF;
END;
$ch31_cleanup$;
SELECT 'CH31_CLEANUP_CONFIRMED';
SQL
  } | training_psql_with_diagnostics -f -
); then
  expected=$(printf 'CH31_ASSERTIONS_PASSED\nCH31_CLEANUP_CONFIRMED')
  if [ "$output" = "$expected" ]; then
    printf 'PASS: constraints, NULL behavior and post-rollback cleanup.\n'
  else
    printf 'FAIL: expected verification markers were missing or unexpected output appeared. Set VERIFY_SQL_DEBUG=1 to compare rows.\n' >&2
    show_training_sql_rows "$expected" "$output"
    exit 1
  fi
else
  report_training_sql_failure "$?"
fi

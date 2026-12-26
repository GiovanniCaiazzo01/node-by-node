#!/bin/sh
# Run only trusted training SQL against the disposable Chapter 29 database.
set -eu
cd "$(dirname "$0")"
if [ "$#" -gt 1 ]; then
  printf 'Usage: sh verify.sh [migration.sql]\n' >&2
  exit 2
fi
candidate=solution-v002.sql
if [ "$#" -eq 1 ]; then candidate=$1; fi
case "$candidate" in
  ''|.*|*..*|*[!a-zA-Z0-9_.-]*) printf 'Invalid migration filename\n' >&2; exit 2 ;;
  *.sql) ;;
  *) printf 'Expected a .sql filename\n' >&2; exit 2 ;;
esac
for file in "$candidate" seed.sql assertions.sql; do
  if [ ! -f "$file" ] || [ -L "$file" ] || [ ! -s "$file" ]; then
    printf 'Missing or invalid SQL file: %s\n' "$file" >&2
    exit 2
  fi
done
. ../30-relational-models-and-schemas/verify-sql.sh
require_training_database

if output=$(
  {
    printf 'BEGIN;\nSET LOCAL lock_timeout = '\''2s'\'';\nSET LOCAL statement_timeout = '\''10s'\'';\nCREATE SCHEMA desk_ch40_lab;\n'
    cat seed.sql
    printf '\n'
    cat "$candidate"
    printf '\n'
    cat <<'SQL'
-- A discarded trial column should leave no trace after ROLLBACK TO.
SAVEPOINT before_trial;
ALTER TABLE desk_ch40_lab.tickets ADD COLUMN trial_only text;
ROLLBACK TO SAVEPOINT before_trial;
SQL
    cat assertions.sql
    cat <<'SQL'
ROLLBACK;
DO $ch40_cleanup$
BEGIN
  IF to_regnamespace('desk_ch40_lab') IS NOT NULL THEN
    RAISE EXCEPTION 'lab schema survived rollback';
  END IF;
END;
$ch40_cleanup$;
SELECT 'CH40_CLEANUP_CONFIRMED';
SQL
  } | training_psql_with_diagnostics -f -
); then
  expected=$(printf 'CH40_ASSERTIONS_PASSED\nCH40_CLEANUP_CONFIRMED')
  if [ "$output" = "$expected" ]; then
    printf 'PASS: migration, historical values, constraints, ledger and rollback.\n'
  else
    printf 'FAIL: expected ordered markers were missing or output was unexpected. Set VERIFY_SQL_DEBUG=1 to compare rows.\n' >&2
    show_training_sql_rows "$expected" "$output"
    exit 1
  fi
else
  report_training_sql_failure "$?"
fi

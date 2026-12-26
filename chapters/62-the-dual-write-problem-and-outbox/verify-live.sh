#!/bin/sh
# Uses only the disposable Chapter 29 PostgreSQL; never a production DSN.
set -eu
cd "$(dirname "$0")"
. ../30-relational-models-and-schemas/verify-sql.sh
for file in pg-example.sql pg-unsafe.sql; do
  if [ ! -s "$file" ] || [ -L "$file" ]; then
    printf 'SETUP: missing or unsafe SQL fixture: %s\n' "$file" >&2
    exit 2
  fi
done
require_training_database

report_sql_output() {
  if [ "${VERIFY_SQL_DEBUG:-0}" = 1 ]; then
    printf '%s\n' "$2" >&2
  fi
  report_training_sql_failure "$1"
}

if positive=$(training_psql -f - < pg-example.sql 2>&1); then
  expected=$(printf 'CH62_COMMIT_CONFIRMED\nCH62_FAILED_INSERT_ROLLED_BACK\nCH62_OWNER_DENIED_AND_INTENT_PENDING')
  if [ "$positive" != "$expected" ]; then
    show_training_sql_rows "$expected" "$positive"
    printf 'FAIL: live SQL did not produce the three ordered assertions. Set VERIFY_SQL_DEBUG=1 for details.\n' >&2
    exit 1
  fi
else
  report_sql_output "$?" "$positive"
fi
if negative=$(training_psql -f - < pg-unsafe.sql 2>&1); then
  printf 'FAIL: deliberately unsafe dual write was not rejected.\n' >&2
  exit 1
else
  status=$?
  case "$status:$negative" in
    3:*CH62_NEGATIVE_SQL_RAN*CH62_UNSAFE_DUAL_WRITE_WITHOUT_INTENT*) ;;
    *) report_sql_output "$status" "$negative" ;;
  esac
fi
printf 'PASS: committed ticket and intent; failed insert rollback; owner denial.\n'
printf 'PASS: real PostgreSQL rejected the unsafe dual write for the intended reason.\n'

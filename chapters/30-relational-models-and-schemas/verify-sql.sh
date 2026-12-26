# Shared by the SQL lab checkers. Call from the chapter directory with trusted SQL.
training_psql() {
  docker compose \
    -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml \
    --project-name "${DESK_PG_PROJECT_NAME:-29-postgresql-in-a-disposable-local-environment}" \
    exec -T db psql -X -q -A -t -v ON_ERROR_STOP=1 \
    -U desk_local -d support_desk "$@"
}

training_psql_with_diagnostics() {
  if [ "${VERIFY_SQL_DEBUG:-0}" = 1 ]; then
    training_psql "$@"
  else
    training_psql "$@" 2>/dev/null
  fi
}

require_training_database() {
  if ! training_psql_with_diagnostics -c 'SELECT 1' >/dev/null; then
    printf 'SETUP: start the disposable Chapter 29 PostgreSQL database and retry. Set VERIFY_SQL_DEBUG=1 for details.\n' >&2
    exit 2
  fi
}

report_training_sql_failure() {
  if [ "$1" -eq 3 ]; then
    printf 'FAIL: PostgreSQL reported a SQL or assertion error. Set VERIFY_SQL_DEBUG=1 for details.\n' >&2
    exit 1
  fi
  printf 'SETUP: the PostgreSQL session did not finish. Set VERIFY_SQL_DEBUG=1 for details.\n' >&2
  exit 2
}

show_training_sql_rows() {
  if [ "${VERIFY_SQL_DEBUG:-0}" = 1 ]; then
    printf 'Expected rows and markers:\n%s\nActual rows and markers:\n%s\n' "$1" "$2" >&2
  fi
}

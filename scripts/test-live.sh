#!/usr/bin/env bash
# Run the PostgreSQL and Redis checks on throwaway Compose projects, then remove them.
# Needs Docker Compose, Node.js 22+ and free loopback ports 55432 and 16379.
set -euo pipefail
cd -- "$(dirname -- "$0")/.."

tag=$(node -p "require('node:crypto').randomBytes(4).toString('hex')")
export DESK_PG_PROJECT_NAME="node-by-node-live-pg-$tag"
redis_project="node-by-node-live-redis-$tag"
DESK_PG_PASSWORD=$(node -p "require('node:crypto').randomBytes(24).toString('hex')")
export DESK_PG_PASSWORD
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk PGPASSWORD="$DESK_PG_PASSWORD"
pg_compose=(docker compose -f chapters/29-postgresql-in-a-disposable-local-environment/compose.yaml -p "$DESK_PG_PROJECT_NAME")
redis_compose=(docker compose -f chapters/56-redis-data-structures-and-clients/compose.yaml -p "$redis_project")

cleanup() {
  local status=$?
  "${pg_compose[@]}" down -v || status=1
  "${redis_compose[@]}" down -v || status=1
  exit "$status"
}
trap cleanup EXIT

"${pg_compose[@]}" up -d --wait --wait-timeout 90 db
"${redis_compose[@]}" up -d --wait --wait-timeout 90 redis

step() { printf '\n== %s\n' "$*"; }

for dir in chapters/3[1-8]-* chapters/40-*; do
  step "$dir"
  suffix=''
  [[ $dir == chapters/40-* ]] && suffix='-v002'
  (cd "$dir" && sh verify.sh "solution$suffix.sql")
  # The unfinished starter must fail on its SQL (1), not on setup (2).
  status=0
  (cd "$dir" && sh verify.sh "starter$suffix.sql") || status=$?
  [[ $status == 1 ]] || { echo "starter$suffix.sql exited $status, expected 1" >&2; exit 1; }
done

step 'chapter 30'
(cd chapters/30-* && node check.mjs solution.sql)

install() { npm ci --ignore-scripts --no-audit --no-fund; }
step 'chapter 39'
(cd chapters/39-* && install && node check.mjs)
for dir in chapters/4[7-9]-* chapters/5[0-2]-* chapters/54-*; do
  step "$dir"
  (cd "$dir" && install && npm test)
done
step 'chapter 53'
(cd chapters/53-* && install && npm run test:postgres)
step 'chapter 62'
(cd chapters/62-* && sh verify-live.sh)
step 'chapter 64'
(cd chapters/64-* && install && npm run test:postgres)
step 'chapter 74'
(cd chapters/74-* && install && npm run measure:postgres)
step 'chapter 56'
(cd chapters/56-* && install && node example.mjs && node check.mjs solution.mjs)
step 'chapter 57'
(cd chapters/57-* && install && npm run test:redis)
step 'chapter 58'
(cd chapters/58-* && install && node check-redis.mjs && npm run test:http)
for dir in chapters/60-* chapters/61-* chapters/81-*; do
  step "$dir"
  (cd "$dir" && install && npm run demo:live)
done
printf '\nPASS: live PostgreSQL and Redis checks\n'

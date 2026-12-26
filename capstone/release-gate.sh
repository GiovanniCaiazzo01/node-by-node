#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"

# Use a new project and throwaway credentials for every invocation.
tag=$(node -p "require('node:crypto').randomBytes(8).toString('hex')")
password=$(node -p "require('node:crypto').randomBytes(24).toString('hex')")
export CAPSTONE_COMPOSE_PROJECT="node-by-node-capstone-release-$tag"
export CAPSTONE_DB_PASSWORD="$password"
export COMPOSE_FILE=compose.yaml
export COMPOSE_PATH_SEPARATOR="${COMPOSE_PATH_SEPARATOR:-:}"
export COMPOSE_PROFILES=
unset CAPSTONE_RELAY_PACE

temp_dir=''
started=0
cleanup() {
  local status=$?
  if [[ $started == 1 ]] && ! docker compose -p "$CAPSTONE_COMPOSE_PROJECT" down -v; then
    printf 'Cleanup failed for %s\n' "$CAPSTONE_COMPOSE_PROJECT" >&2
    if [[ $status == 0 ]]; then status=1; fi
  fi
  if [[ -n $temp_dir ]]; then
    if ! rm -f -- "$temp_dir/network.yaml" || ! rmdir -- "$temp_dir"; then
      printf 'Cleanup failed for the temporary network override in %s\n' "$temp_dir" >&2
      if [[ $status == 0 ]]; then status=1; fi
    fi
  fi
  if [[ $status == 0 ]]; then printf '\nPASS: local release checks\n'; fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ -n ${CAPSTONE_RELEASE_SUBNET:-} ]]; then
  if [[ ! $CAPSTONE_RELEASE_SUBNET =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}/[0-9]{1,2}$ ]]; then
    printf 'CAPSTONE_RELEASE_SUBNET must be an unused IPv4 subnet in CIDR notation.\n' >&2
    exit 2
  fi
  temp_dir=$(mktemp -d)
  printf 'networks:\n  default:\n    ipam:\n      config:\n        - subnet: %s\n' "$CAPSTONE_RELEASE_SUBNET" > "$temp_dir/network.yaml"
  export COMPOSE_FILE="$COMPOSE_FILE$COMPOSE_PATH_SEPARATOR$temp_dir/network.yaml"
fi

printf '\n[1/4] Offline security checks\n'
node ../chapters/55-security-review-and-ci-gates/gate.mjs
printf '\n[2/4] Install the locked capstone dependencies\n'
npm ci --ignore-scripts --no-audit --no-fund
printf '\n[3/4] Audit the installed dependency tree\n'
npm audit --audit-level=high --no-offline
printf '\n[4/4] Real HTTP, PostgreSQL and Redis checks in %s\n' "$CAPSTONE_COMPOSE_PROJECT"
started=1
docker compose -p "$CAPSTONE_COMPOSE_PROJECT" up -d --wait --wait-timeout 90 postgres redis
npm test

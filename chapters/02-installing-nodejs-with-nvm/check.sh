#!/usr/bin/env bash
# Inspect the selected environment without installing or switching versions.
fail() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }
chapter=$(cd "$(dirname "$0")" && pwd) || exit 1
target=${1:-$chapter}
[ -f "$target/.nvmrc" ] || fail "Missing $target/.nvmrc"
IFS= read -r requested < "$target/.nvmrc" || fail '.nvmrc needs a final newline'
[[ "$requested" == 'lts/*' || "$requested" =~ ^v?[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail '.nvmrc must contain lts/* or an exact Node.js version'
printf '%s\n' "$requested" | cmp -s - "$target/.nvmrc" || fail '.nvmrc must contain one line'

# Child shells inherit PATH, but must load the nvm function separately.
if [ -z "${NVM_DIR:-}" ]; then
  export NVM_DIR="$([ -z "${XDG_CONFIG_HOME:-}" ] && printf %s "$HOME/.nvm" || printf %s "$XDG_CONFIG_HOME/nvm")"
fi
[ -s "$NVM_DIR/nvm.sh" ] || fail 'nvm.sh not found; export the correct NVM_DIR'
. "$NVM_DIR/nvm.sh" --no-use || fail 'Cannot load nvm'
resolved=$(nvm version "$requested") || fail 'Requested Node.js version is not installed; run nvm install in the target directory'
active=$(node --version) || fail 'Node.js is not available; run nvm use in the target directory'
[ "$active" = "$resolved" ] || fail 'Active Node.js does not match .nvmrc; run nvm use in the target directory'
expected="$NVM_DIR/versions/node/$active/bin"
[ "$(command -v node)" = "$expected/node" ] || fail 'node is not the expected nvm executable'
[ "$(node -p 'Boolean(process.release.lts)')" = 'true' ] || fail 'Select an LTS release with nvm install --lts'
[ "$(command -v npm)" = "$expected/npm" ] || fail 'npm is not beside the selected node executable'
npm_version=$(npm --version) || fail 'npm could not run'
[[ "$npm_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail 'npm did not report a release version'
bash "$chapter/example.sh" || fail 'Environment example failed'
printf 'PASS: Node.js LTS and npm selected through nvm\n'

#!/usr/bin/env bash
# Inspect the executables inherited from your terminal; do not switch versions.
set -e
printf 'Node executable: %s\n' "$(command -v node)"
printf 'npm executable: %s\n' "$(command -v npm)"
node -p 'JSON.stringify({ node: process.version, lts: process.release.lts, executable: process.execPath, platform: process.platform, arch: process.arch }, null, 2)'
npm --version

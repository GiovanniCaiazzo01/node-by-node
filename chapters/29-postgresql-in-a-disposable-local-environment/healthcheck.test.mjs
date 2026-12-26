import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const compose = readFileSync(new URL('./compose.yaml', import.meta.url), 'utf8');

// The Compose flow-style sequence is also valid JSON, so no YAML parser is needed.
function healthcheckCommand(source) {
  const dbSection = source.split(/^  client:/m)[0];
  const line = dbSection.split('\n').find((entry) => /^\s+test:\s*\[/.test(entry));
  assert.ok(line, 'db must define a healthcheck');
  const match = line.match(/^\s+test:\s*(\[.*\])\s*$/);
  assert.ok(match, 'expected an inline Compose healthcheck command');
  const [kind, command] = JSON.parse(match[1]);
  assert.equal(kind, 'CMD-SHELL');
  return command;
}

function assertTcpProbe(command) {
  assert.match(command, /^pg_isready -q -h 127\.0\.0\.1\s/, 'the probe must use loopback TCP, not the initialization Unix socket');
  assert.match(command, /-U "\$\$\{POSTGRES_USER\}" -d "\$\$\{POSTGRES_DB\}"$/, 'keep the configured role and database');
}

test('database healthcheck uses TCP instead of the temporary initialization socket', () => {
  assertTcpProbe(healthcheckCommand(compose));
});

test('a socket-only probe is rejected by the readiness rule', () => {
  assert.throws(() => assertTcpProbe('pg_isready -q -U "$${POSTGRES_USER}" -d "$${POSTGRES_DB}"'));
});

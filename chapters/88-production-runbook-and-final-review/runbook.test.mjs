import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { planIncident } from './solution.mjs';

const healthy = {
  crossOwnerAccess: false,
  ticketErrorSpike: false,
  queueBacklog: false,
  databaseReachable: true,
  previousAppCompatible: true,
  outboxIntact: true,
};

test('healthy snapshot is observation, not a deployment approval', () => {
  assert.equal(planIncident(healthy).action, 'continue-monitoring');
});

test('security outranks a release regression', () => {
  assert.equal(planIncident({ ...healthy, crossOwnerAccess: true, ticketErrorSpike: true }).priority, 'security');
});

test('database outage takes precedence over app rollback', () => {
  assert.equal(planIncident({ ...healthy, databaseReachable: false, ticketErrorSpike: true }).action, 'investigate-database');
});

test('outbox uncertainty precedes queue retry', () => {
  assert.equal(planIncident({ ...healthy, outboxIntact: false, queueBacklog: true }).action, 'stop-and-reconcile');
});

test('rollback requires a compatible prior application', () => {
  assert.equal(planIncident({ ...healthy, ticketErrorSpike: true }).action, 'consider-app-rollback');
  assert.equal(planIncident({ ...healthy, ticketErrorSpike: true, previousAppCompatible: false }).action, 'hold-release-and-escalate');
});

test('backlog is work to preserve, not erase', () => {
  assert.equal(planIncident({ ...healthy, queueBacklog: true }).action, 'inspect-consumers-and-retry');
});

test('malformed evidence fails closed', () => {
  for (const value of [null, [], {}, { ...healthy, outboxIntact: 'yes' }]) {
    assert.throws(() => planIncident(value), TypeError);
  }
});

test('the self-checking example runs in a separate Node process', () => {
  const run = spawnSync(process.execPath, ['example.mjs'], { cwd: import.meta.dirname, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /DRY RUN ONLY/);
});

test('checker accepts the solution, rejects the unsafe starter, reports usage error', () => {
  const run = (args) => spawnSync(process.execPath, ['check.mjs', ...args], {
    cwd: import.meta.dirname, encoding: 'utf8',
  });
  const good = run(['./solution.mjs']);
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /PASS: 64 incident paths/);
  const bad = run(['./starter.mjs']);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /ownership exposure/);
  assert.equal(run([]).status, 2);
  const extra = run(['./solution.mjs', 'extra']);
  assert.equal(extra.status, 2, extra.stderr);
  assert.match(extra.stderr, /Usage:/);
  const missing = run(['./example.mjs/missing.mjs']);
  assert.equal(missing.status, 2, missing.stderr);
  assert.match(missing.stderr, /^SETUP:/);
});

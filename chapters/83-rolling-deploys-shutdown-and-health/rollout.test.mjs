import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { routeDecision } from './policy.mjs';
import { runScenario } from './example.mjs';

for (const phase of ['serving', 'draining']) {
  test(`policy: ${phase}`, () => {
    assert.deepEqual(routeDecision({ phase, route: 'live' }), { status: 200, admit: false });
    assert.deepEqual(routeDecision({ phase, route: 'ready' }),
      { status: phase === 'serving' ? 200 : 503, admit: false });
    assert.deepEqual(routeDecision({ phase, route: 'ticket' }),
      { status: phase === 'serving' ? 200 : 503, admit: phase === 'serving' });
  });
}
test('invalid policy state is not interpreted as serving', () => {
  for (const args of [{ phase: 'closed', route: 'ticket' },
    { phase: 'serving', route: '/unknown' }, {}, undefined]) {
    assert.throws(() => routeDecision(args), RangeError);
  }
});
test('rolling replacement: real HTTP and two real child processes', async () => {
  const result = await runScenario();
  assert.notEqual(result.oldPid, result.newPid);
  assert.deepEqual([result.readiness, result.liveness, result.refused, result.held, result.newTicket],
    [503, 200, 503, 200, 200]);
  assert.equal(result.refusedOnReusedSocket, true);
  assert.equal(result.forced, false);
});
test('independent solution passes checker', () => {
  const result = spawnSync(process.execPath, ['check.mjs', './solution.mjs'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /PASS/);
});
test('broken starter is rejected for accepting new work while draining', () => {
  const result = spawnSync(process.execPath, ['check.mjs', './starter.mjs'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /draining\/ticket/);
});
test('checker usage is an error, not a successful check', () => {
  assert.equal(spawnSync(process.execPath, ['check.mjs'], { encoding: 'utf8' }).status, 2);
});

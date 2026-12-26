import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const script = fileURLToPath(new URL('./cluster-service.mjs', import.meta.url));

function waitFor(child, kind, ms = 6_000) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => done(new Error(`Timed out waiting for ${kind}`)), ms);
    const onMessage = (message) => {
      if (message?.kind === 'fatal') done(new Error(message.reason));
      else if (message?.kind === kind) done(null, message);
    };
    const onExit = (code, signal) => done(new Error(`Cluster primary exited early: ${code}/${signal}`));
    const onError = (error) => done(error);
    function done(error, value) {
      clearTimeout(timeout);
      child.off('message', onMessage);
      child.off('exit', onExit);
      child.off('error', onError);
      if (error) reject(error);
      else resolve(value);
    }
    child.on('message', onMessage);
    child.once('exit', onExit);
    child.once('error', onError);
  });
}

async function countRequest(port) {
  const result = await fetch(`http://127.0.0.1:${port}/count`, {
    headers: { connection: 'close' }, signal: AbortSignal.timeout(2_000),
  });
  assert.equal(result.status, 200);
  return result.json();
}

export async function runScenario() {
  const child = fork(script, [], { execArgv: [], stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  let errors = '';
  child.stderr.on('data', chunk => { errors = (errors + chunk.toString()).slice(-2_000); });
  let stopped = false;
  try {
    const started = await waitFor(child, 'ready');
    assert.equal(started.workers.length, 2);
    const initialPids = started.workers.map(w => w.pid);
    assert.equal(new Set(initialPids).size, 2);
    const results = [];
    for (let i = 0; i < 8; i++) results.push(await countRequest(started.port));
    assert.ok(results.every(r => initialPids.includes(r.pid)));

    const beforeReply = waitFor(child, 'snapshot');
    child.send({ kind: 'snapshot' });
    const before = (await beforeReply).workers;
    assert.equal(before.reduce((sum, w) => sum + w.handled, 0), 8);
    const victim = before.find(w => w.handled > 0);
    assert.ok(victim);

    const restartedReply = waitFor(child, 'restarted');
    child.send({ kind: 'fail', workerId: victim.workerId });
    const restarted = await restartedReply;
    assert.equal(restarted.port, started.port);
    assert.equal(restarted.workers.length, 2);
    assert.ok(!restarted.workers.some(w => w.pid === victim.pid));

    const afterReply = waitFor(child, 'snapshot');
    child.send({ kind: 'snapshot' });
    const after = (await afterReply).workers;
    const survivor = before.find(w => w.workerId !== victim.workerId);
    assert.equal(after.find(w => w.workerId === survivor.workerId)?.handled, survivor.handled);
    const replacement = after.find(w => w.workerId !== survivor.workerId);
    assert.equal(replacement.handled, 0);
    const healthy = await countRequest(started.port);
    assert.ok(restarted.workers.some(w => w.pid === healthy.pid));

    const report = { portShared: true, firstPids: initialPids, handledBefore: before.map(w => w.handled),
      failedPid: victim.pid, newPid: replacement.pid, replacementStartsAtZero: true, httpAfterRestart: 200 };
    const stopReply = waitFor(child, 'stopped');
    child.send({ kind: 'stop' });
    await stopReply;
    stopped = true;
    return report;
  } finally {
    if (!stopped && child.connected) child.send({ kind: 'stop' });
    // A bounded cleanup even if the parent process or its children become stuck.
    const deadline = setTimeout(() => child.kill('SIGKILL'), 3_000);
    try {
      if (child.exitCode === null && child.signalCode === null) {
        await new Promise(resolve => child.once('exit', resolve));
      }
    } finally { clearTimeout(deadline); }
    if (errors && process.env.CH77_DEBUG === '1') console.error(errors);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runScenario().then(report => console.log('RESULT ' + JSON.stringify(report))).catch(error => {
    console.error('Cluster demonstration failed:', error.message);
    process.exitCode = 1;
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { Agent, get } from 'node:http';
import { fileURLToPath } from 'node:url';

const replicaFile = fileURLToPath(new URL('./replica.mjs', import.meta.url));

function waitFor(child, type, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error(`Timed out waiting for ${type}`)), timeoutMs);
    const onMessage = (message) => {
      if (message?.type === type) finish(null, message);
    };
    const onExit = (code, signal) => finish(new Error(`Replica exited before ${type}: ${code ?? signal}`));
    function finish(error, message) {
      clearTimeout(timer);
      child.off('message', onMessage);
      child.off('exit', onExit);
      if (error) reject(error);
      else resolve(message);
    }
    child.on('message', onMessage);
    child.once('exit', onExit);
  });
}

test('an unfinished ticket is forcibly interrupted at the shutdown deadline', { timeout: 10000 }, async () => {
  const child = fork(replicaFile, [], {
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    env: { ...process.env, REPLICA_LABEL: 'forced-test' },
  });
  try {
    const listening = await waitFor(child, 'listening');
    const held = waitFor(child, 'hold-started');
    const request = fetch(`http://127.0.0.1:${listening.port}/tickets/hold`, {
      signal: AbortSignal.timeout(6000),
    });
    // Attach a rejection handler right away; the server deliberately drops this response.
    const outcome = request.then(() => null, (error) => error);
    await held;
    const draining = waitFor(child, 'draining');
    const deadline = waitFor(child, 'deadline');
    const stopped = waitFor(child, 'stopped');
    const exit = new Promise(resolve => child.once('exit', resolve));
    child.kill('SIGTERM');
    await draining;
    await deadline;
    const interruption = await outcome;
    // A client-side 6s AbortSignal timeout is not evidence that the server cut the socket.
    assert.equal(interruption?.name, 'TypeError');
    assert.deepEqual(await stopped, {
      type: 'stopped', forced: true, resourceClosed: true, error: null,
    });
    assert.equal(await exit, 0);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.kill('SIGKILL');
      await exited;
    }
  }
});

test('a keep-alive client does not delay a drain whose work has finished', { timeout: 10000 }, async () => {
  const child = fork(replicaFile, [], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  const agent = new Agent({ keepAlive: true });
  try {
    const { port } = await waitFor(child, 'listening');
    const held = waitFor(child, 'hold-started');
    const response = new Promise((resolve, reject) => {
      get({ host: '127.0.0.1', port, path: '/tickets/hold', agent }, (res) => {
        res.resume();
        res.once('end', () => resolve(res));
      }).once('error', reject);
    });
    await held;
    const closing = waitFor(child, 'closing');
    const stopped = waitFor(child, 'stopped');
    child.kill('SIGTERM');
    await closing; // server.close() has run while this connection was still busy.
    child.send({ type: 'release' });
    const { statusCode, headers } = await response;
    assert.equal(statusCode, 200);
    assert.equal(headers.connection, 'close');
    assert.equal((await stopped).forced, false);
  } finally {
    agent.destroy();
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.kill('SIGKILL');
      await exited;
    }
  }
});

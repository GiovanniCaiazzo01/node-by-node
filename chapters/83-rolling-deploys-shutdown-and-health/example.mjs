import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { Agent, get } from 'node:http';
import { fileURLToPath } from 'node:url';

const childFile = fileURLToPath(new URL('./replica.mjs', import.meta.url));

function message(child, type, timeoutMs = 4500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error(`timeout waiting for ${type}`)), timeoutMs);
    function cleanup() {
      clearTimeout(timer);
      child.off('message', onMessage);
      child.off('exit', onExit);
    }
    function finish(error, payload) {
      cleanup();
      if (error) reject(error); else resolve(payload);
    }
    function onMessage(payload) { if (payload?.type === type) finish(null, payload); }
    function onExit(code) { finish(new Error(`${type}: child exited ${code}`)); }
    child.on('message', onMessage);
    child.once('exit', onExit);
  });
}
async function launch(label) {
  const child = fork(childFile, [], {
    env: { ...process.env, REPLICA_LABEL: label },
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
  });
  const { port, pid } = await message(child, 'listening');
  return { child, url: `http://127.0.0.1:${port}`, pid };
}
async function read(url, agent = false) {
  const { response, reusedSocket } = await new Promise((resolve, reject) => {
    const request = get(url, { agent, signal: AbortSignal.timeout(4000) }, response => {
      resolve({ response, reusedSocket: request.reusedSocket });
    });
    request.once('error', reject);
  });
  response.setEncoding('utf8');
  let body = '';
  for await (const chunk of response) body += chunk;
  return { status: response.statusCode, body: JSON.parse(body), reusedSocket };
}
async function cleanup(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const ended = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGKILL');
  await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, 1500))]);
}

export async function runScenario() {
  let old;
  let replacement;
  const oldConnection = new Agent({ keepAlive: true, maxSockets: 1 });
  try {
    old = await launch('old');
    assert.equal((await read(`${old.url}/ready`)).status, 200);
    // Create the replacement and check it BEFORE withdrawing the old process.
    replacement = await launch('new');
    assert.notEqual(replacement.pid, old.pid);
    assert.equal((await read(`${replacement.url}/ready`)).status, 200);

    const heldStarted = message(old.child, 'hold-started');
    const heldRequest = read(`${old.url}/tickets/hold`);
    heldRequest.catch(() => {}); // Cleanup can close the request before the controller awaits it.
    await heldStarted;
    // Return an HTTP response before the signal, leaving its socket available for reuse.
    assert.equal((await read(`${old.url}/ready`, oldConnection)).status, 200);
    const oldExit = new Promise((resolve) => old.child.once('exit', resolve));
    const draining = message(old.child, 'draining');
    const stopped = message(old.child, 'stopped');
    stopped.catch(() => {});
    old.child.kill('SIGTERM');
    await draining;
    old.child.kill('SIGTERM'); // Repeated signal does not start a second close.
    const refusedWork = await read(`${old.url}/tickets`, oldConnection);
    assert.equal(refusedWork.reusedSocket, true, 'the new request must reuse the pre-drain connection');
    const readyWhileDraining = await read(`${old.url}/ready`);
    const liveWhileDraining = await read(`${old.url}/live`);
    assert.equal(readyWhileDraining.status, 503);
    assert.equal(liveWhileDraining.status, 200);
    assert.equal(refusedWork.status, 503);

    old.child.send({ type: 'release' });
    const oldResult = await heldRequest;
    assert.equal(oldResult.status, 200);
    assert.equal(oldResult.body.finished, true);
    const stoppedMessage = await stopped;
    await oldExit;
    assert.equal(stoppedMessage.forced, false);
    assert.equal(stoppedMessage.resourceClosed, true);
    const nextTicket = await read(`${replacement.url}/tickets`);
    assert.equal(nextTicket.status, 200);
    assert.equal(nextTicket.body.replica, 'new');
    return { oldPid: old.pid, newPid: replacement.pid, readiness: readyWhileDraining.status,
      liveness: liveWhileDraining.status, refused: refusedWork.status, refusedOnReusedSocket: refusedWork.reusedSocket,
      held: oldResult.status, newTicket: nextTicket.status, forced: stoppedMessage.forced };
  } finally {
    oldConnection.destroy();
    await Promise.all([cleanup(old?.child), cleanup(replacement?.child)]);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const result = await runScenario();
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}

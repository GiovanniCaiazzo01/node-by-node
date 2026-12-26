import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { measure } from './probe.mjs';

// The probe and server use distinct event loops, unlike a same-process demo.
// They still share one machine: this is not a controlled Watt comparison.
export async function runNativeSeparated(options = {}) {
  const child = fork(new URL('./native-child.mjs', import.meta.url), [], {
    stdio: ['ignore', 'ignore', 'inherit', 'ipc']
  });
  const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  try {
    const ready = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish(new Error('native server startup timed out')), 4000);
      function cleanup() {
        clearTimeout(timeout);
        child.off('message', onMessage);
        child.off('error', onError);
        child.off('exit', onExit);
      }
      function finish(error, value) { cleanup(); error ? reject(error) : resolve(value); }
      function onMessage(message) {
        if (message?.type === 'ready' && Number.isInteger(message.port) && message.port > 0 && message.pid === child.pid) {
          finish(null, message);
        }
      }
      function onError(error) { finish(error); }
      function onExit(code, signal) { finish(new Error(`native server exited before readiness: ${code ?? signal}`)); }
      child.on('message', onMessage);
      child.once('error', onError);
      child.once('exit', onExit);
    });
    const result = await measure(`http://127.0.0.1:${ready.port}`, options);
    return { ...result, serverPid: ready.pid, probePid: process.pid };
  } finally {
    if (child.exitCode === null && child.signalCode === null && child.connected) {
      child.send({ type: 'stop' }, () => { /* A lost IPC reply must not mask the probe result. */ });
    }
    const term = setTimeout(() => child.kill('SIGTERM'), 1500);
    const hard = setTimeout(() => child.kill('SIGKILL'), 3000);
    await exited;
    clearTimeout(term);
    clearTimeout(hard);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 2) {
    console.error('Usage: node example.mjs');
    process.exitCode = 2;
  } else {
    try {
      const result = await runNativeSeparated();
      assert.equal(result.succeeded, 40);
      assert.equal(result.failed, 0);
      console.log(`Separate Node processes: ${result.serverPid !== result.probePid}`);
      console.log('Native process-isolated loopback observation (not a Watt comparison):', JSON.stringify(result));
    } catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}

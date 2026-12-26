import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const workerFile = fileURLToPath(new URL('./replica.mjs', import.meta.url));

export function startReplica(id) {
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,19}$/.test(id)) {
    return Promise.reject(new TypeError('Replica id must be a short lowercase identifier'));
  }
  const child = fork(workerFile, [], {
    env: { ...process.env, REPLICA_ID: id },
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish(new Error(`Replica ${id} did not start within 3 seconds`));
    }, 3000);
    function cleanup() {
      clearTimeout(timer);
      child.off('message', onMessage);
      child.off('error', onError);
      child.off('exit', onExit);
    }
    function finish(error, info) {
      cleanup();
      if (error) reject(error);
      else resolve({ child, ...info });
    }
    function onMessage(message) {
      if (message?.type === 'ready' && message.id === id && Number.isInteger(message.port)) {
        finish(null, { id, port: message.port, pid: message.pid });
      }
    }
    function onError(error) { finish(error); }
    function onExit(code, signal) { finish(new Error(`Replica ${id} exited before readiness (${code ?? signal})`)); }
    child.on('message', onMessage);
    child.once('error', onError);
    child.once('exit', onExit);
  });
}

export async function stopReplica(replica) {
  if (!replica) return;
  const { child } = replica;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => child.kill('SIGKILL'), 1500);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    if (child.connected) child.send({ type: 'stop' }, (error) => {
      if (error && child.exitCode === null) child.kill('SIGKILL');
    });
    else child.kill('SIGKILL');
  });
}

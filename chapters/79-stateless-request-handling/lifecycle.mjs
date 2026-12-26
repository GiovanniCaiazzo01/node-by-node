import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export async function startChild(file, environment = {}) {
  if (!['store.mjs', 'replica.mjs'].includes(file)) throw new TypeError('Unknown demo process');
  const child = fork(fileURLToPath(new URL(file, import.meta.url)), [], {
    env: { ...process.env, ...environment }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  try {
    const ready = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`${file} startup timed out`)), 4000);
      const cleanup = () => {
        clearTimeout(timeout);
        child.off('message', onMessage);
        child.off('exit', onExit);
        child.off('error', onError);
      };
      const onMessage = (message) => { if (message?.type === 'ready') { cleanup(); resolve(message); } };
      const onExit = (code) => { cleanup(); reject(new Error(`${file} exited before ready (${code})`)); };
      const onError = (error) => { cleanup(); reject(error); };
      child.on('message', onMessage);
      child.once('exit', onExit);
      child.once('error', onError);
    });
    return { child, port: ready.port, pid: ready.pid };
  } catch (error) {
    child.kill('SIGKILL');
    throw error;
  }
}

export async function seedSession(store, token, userId) {
  if (!store?.child?.connected) throw new Error('store disconnected');
  const requestId = `${Date.now()}-${Math.random()}`;
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { cleanup(); reject(new Error('seed timed out')); }, 1500);
    const cleanup = () => {
      clearTimeout(timeout);
      store.child.off('message', onMessage);
      store.child.off('exit', onExit);
    };
    const onMessage = (message) => {
      if (message?.type === 'seeded' && message.requestId === requestId) { cleanup(); resolve(); }
    };
    const onExit = () => { cleanup(); reject(new Error('store exited during seed')); };
    store.child.on('message', onMessage);
    store.child.once('exit', onExit);
    store.child.send({ type: 'seed', token, userId, requestId });
  });
}

export async function stopChild(processInfo) {
  const child = processInfo?.child;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    const timeout = setTimeout(() => child.kill('SIGKILL'), 1500);
    const complete = () => { clearTimeout(timeout); resolve(); };
    child.once('exit', complete);
    if (child.connected) child.send({ type: 'stop' });
    else child.kill('SIGTERM');
  });
}

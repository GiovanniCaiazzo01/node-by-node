import { fork } from 'node:child_process';
import { Agent, request } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

// These drills call the local API directly and reuse connections during the load exercise.
const localAgent = new Agent({ keepAlive: true });

export async function until(read, description, timeout = 10000) {
  const deadline = Date.now() + timeout;
  do {
    const result = await read();
    if (result) return result;
    await delay(80);
  } while (Date.now() < deadline);
  throw new Error(`Timed out waiting for ${description}`);
}

export function requests(url) {
  return async (method, path, { token, body, headers: inputHeaders, includeHeaders = false } = {}) => {
    const headers = { ...inputHeaders };
    if (token) headers.authorization = `Bearer ${token}`;
    const payload = body ? JSON.stringify(body) : undefined;
    if (payload !== undefined) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = Buffer.byteLength(payload);
    }
    const reply = await new Promise((resolve, reject) => {
      const call = request(url + path, {
        method, headers, agent: localAgent, signal: AbortSignal.timeout(5000),
      }, resolve);
      call.once('error', reject);
      call.end(payload);
    });
    reply.setEncoding('utf8');
    let contents = '';
    for await (const chunk of reply) contents += chunk;
    const result = { status: reply.statusCode, body: reply.statusCode === 204 ? null : JSON.parse(contents) };
    if (includeHeaders) result.headers = reply.headers;
    return result;
  };
}

export function start(entry, role, target = 'source', env = {}) {
  const child = fork(fileURLToPath(new URL(entry, import.meta.url)), [role], {
    env: { ...process.env, ...env, CAPSTONE_PORT: '0', CAPSTONE_TARGET: target }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  const messages = [];
  child.on('message', message => messages.push(message));
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  child.on('error', error => { output += error.message; });
  return { child, messages, output: () => output };
}

export const exited = ({ child }) => child.exitCode !== null || child.signalCode !== null;
export async function ready(state) {
  return until(() => {
    if (exited(state)) throw new Error(`Child exited before ready: ${state.output()}`);
    return state.messages.find(message => message.ready);
  }, 'child readiness');
}

export async function stop(state) {
  if (!state || exited(state)) return;
  state.child.kill('SIGTERM');
  try { await until(() => exited(state), 'graceful child exit', 4000); }
  catch {
    state.child.kill('SIGKILL');
    await until(() => exited(state), 'forced child exit', 2000);
  }
}

import { createServer } from 'node:http';
import { createGate } from './gate.mjs';
import { createCircuit } from './circuit.mjs';

function reply(res, status, body, headers = {}) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  });
  res.end(JSON.stringify(body));
}

// This GET-only demonstration never accepts a user-supplied upstream URL.
export async function startTicketService({
  dependencyUrl, maxActive = 2, timeoutMs = 80, failuresToOpen = 2,
  cooldownMs = 200, now,
} = {}) {
  if (typeof dependencyUrl !== 'string' || !/^https?:\/\//.test(dependencyUrl) ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1) {
    throw new TypeError('invalid dependency URL or timeout');
  }
  const gate = createGate(maxActive);
  const circuit = createCircuit({ failuresToOpen, cooldownMs, ...(now ? { now } : {}) });
  const server = createServer(async (req, res) => {
    if (req.method !== 'GET') {
      reply(res, 405, { error: 'method_not_allowed' }, { allow: 'GET' });
      return;
    }
    if (req.url === '/health') {
      reply(res, 200, { ok: true });
      return;
    }
    if (req.url !== '/tickets/101') {
      reply(res, 404, { error: 'not_found' });
      return;
    }
    const release = gate.enter();
    if (!release) {
      reply(res, 503, { error: 'overloaded' }, { 'retry-after': '1' });
      return;
    }
    const permit = circuit.begin();
    if (!permit) {
      release();
      reply(res, 503, { error: 'circuit_open' }, { 'retry-after': '1' });
      return;
    }
    const controller = new AbortController();
    let deadlineExpired = false;
    const deadline = setTimeout(() => { deadlineExpired = true; controller.abort(); }, timeoutMs);
    let clientDisconnected = false;
    const onClose = () => {
      if (!res.writableEnded) { clientDisconnected = true; controller.abort(); }
    };
    res.once('close', onClose);
    let outcome = false;
    try {
      const upstream = await fetch(dependencyUrl, { signal: controller.signal });
      if (!upstream.ok) {
        await upstream.body?.cancel();
        reply(res, 502, { error: 'dependency_failed' });
        return;
      }
      const ticket = await upstream.json();
      if (ticket?.ticketId !== 101 || ticket?.status !== 'open') {
        reply(res, 502, { error: 'invalid_dependency_reply' });
        return;
      }
      outcome = true;
      reply(res, 200, ticket);
    } catch {
      if (clientDisconnected && !deadlineExpired) outcome = null;
      reply(res, deadlineExpired ? 504 : 502, {
        error: deadlineExpired ? 'dependency_timeout' : 'dependency_failed',
      });
    } finally {
      clearTimeout(deadline);
      res.off('close', onClose);
      circuit.finish(permit, outcome);
      release();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    snapshot() { return { gate: gate.snapshot(), circuit: circuit.snapshot() }; },
    async close() {
      await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
    },
  };
}

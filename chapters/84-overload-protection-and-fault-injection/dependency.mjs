import { createServer } from 'node:http';

// An isolated loopback fixture. Its unfinished work is not cancelled by a client abort.
export async function startTicketDependency() {
  let mode = 'ok';
  let started = 0;
  let finished = 0;
  const held = new Set();
  const server = createServer(async (req, res) => {
    if (req.method !== 'GET' || req.url !== '/ticket') {
      res.writeHead(404).end();
      return;
    }
    started += 1;
    const selected = mode; // Each request keeps the failure mode at arrival.
    if (selected === 'hold') await new Promise((resolve) => held.add(resolve));
    finished += 1; // Stand-in for a downstream action, even if its caller has gone.
    if (res.destroyed) return;
    res.setHeader('content-type', 'application/json');
    if (selected === 'error') res.writeHead(503).end(JSON.stringify({ error: 'dependency_down' }));
    else if (selected === 'invalid') res.writeHead(200).end('{"ticketId":202}');
    else res.writeHead(200).end(JSON.stringify({ ticketId: 101, status: 'open' }));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    url: 'http://127.0.0.1:' + server.address().port + '/ticket',
    setMode(next) {
      if (!['ok', 'error', 'hold', 'invalid'].includes(next)) throw new TypeError('unknown fixture mode');
      mode = next;
    },
    snapshot() { return { started, finished, held: held.size }; },
    releaseHeld() { for (const release of held) release(); held.clear(); },
    async close() {
      this.releaseHeld();
      const stopped = new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
      server.closeAllConnections(); // Test-only fixture: no external clients to preserve.
      await stopped;
    },
  };
}

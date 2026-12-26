import http from 'node:http';
import { routeDecision } from './policy.mjs';

const label = process.env.REPLICA_LABEL ?? 'unnamed';
const graceMs = 700; // Local time for a balancer to stop selecting this replica.
const deadlineMs = 2400; // Local termination budget, NOT a deployment default.
let phase = 'serving';
let pending = null;
let stopping = false;
let forced = false;
let releaseResource = false;
let forceTimer;

function notice(type, data = {}) {
  if (process.connected) process.send({ type, ...data });
}
function json(res, status, value) {
  const headers = { 'content-type': 'application/json' };
  // Otherwise a client's keep-alive connection outlives its last response and
  // delays server.close() until the force deadline.
  if (phase === 'draining') headers.connection = 'close';
  res.writeHead(status, headers);
  res.end(JSON.stringify(value));
}
const server = http.createServer((req, res) => {
  if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' });
  const route = req.url === '/live' ? 'live' : req.url === '/ready' ? 'ready' :
    req.url === '/tickets' || req.url === '/tickets/hold' ? 'ticket' : null;
  if (route === null) return json(res, 404, { error: 'not_found' });
  const { status, admit } = routeDecision({ phase, route });
  if (route === 'live') return json(res, status, { alive: true, phase });
  if (route === 'ready') return json(res, status, { ready: status === 200 });
  if (!admit) return json(res, status, { error: 'draining' });
  if (req.url === '/tickets') return json(res, 200, { ticket: 'T-100', replica: label });
  if (pending) return json(res, 429, { error: 'one_hold_at_a_time' });
  pending = res;
  res.once('close', () => { if (pending === res) pending = null; });
  notice('hold-started');
});

function beginDrain() {
  if (stopping) return;
  stopping = true;
  phase = 'draining';
  notice('draining');
  // Deadline spans both route withdrawal and in-flight HTTP drain.
  forceTimer = setTimeout(() => {
    forced = true;
    notice('deadline');
    server.closeAllConnections(); // May interrupt unfinished work.
  }, deadlineMs);
  setTimeout(() => {
    notice('closing');
    server.close((error) => {
      clearTimeout(forceTimer);
      releaseResource = true; // Stand-in for closing a DB pool AFTER handlers.
      notice('stopped', { forced, resourceClosed: releaseResource, error: error?.code ?? null });
      if (process.connected) process.disconnect();
      if (error) process.exitCode = 1;
    });
  }, graceMs);
}
process.on('SIGTERM', beginDrain); // A second signal must not restart shutdown.
process.on('message', (message) => {
  if (message?.type === 'release' && pending) {
    const response = pending;
    pending = null;
    json(response, 200, { ticket: 'T-100', replica: label, finished: true });
    notice('hold-finished');
  }
});
server.listen(0, '127.0.0.1', () => notice('listening', { port: server.address().port, pid: process.pid }));

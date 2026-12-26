import assert from 'node:assert/strict';
import { on } from 'node:events';
import { performance } from 'node:perf_hooks';
import { summarizeMeasured } from '../chapters/67-performance-experiments-and-baselines/baseline.mjs';
import { openPool } from './db.mjs';
import { openQueue } from './notices.mjs';
import { ready, requests, start, stop, until } from './test-support.mjs';

const ticketsPerWindow = 24;
const concurrency = 8;
const description = 'Synthetic workload ticket';
const change = { expectedStatus: 'open', status: 'in_progress' };

async function burst(operations) {
  const samples = [];
  let next = 0;
  const started = performance.now();
  async function client() {
    while (next < operations.length) {
      const { route, perform, check } = operations[next++];
      const requested = performance.now();
      let outcome;
      try {
        const reply = await perform();
        outcome = check(reply) ? 'ok' : reply.status === 200 ? 'wrong-body' : `http-${reply.status}`;
      } catch {
        outcome = 'request-failed';
      }
      samples.push({ route, ok: outcome === 'ok', outcome, ms: performance.now() - requested });
    }
  }
  await Promise.all(Array.from({ length: concurrency }, client));
  return { samples, elapsed: performance.now() - started };
}

function print(report) {
  console.log(JSON.stringify(report, (_key, value) =>
    typeof value === 'number' && !Number.isInteger(value) ? Number(value.toFixed(3)) : value));
}

const pool = openPool();
const queue = openQueue();
const children = new Set();

function launch(role, env) {
  const child = start('./serve.mjs', role, 'source', env);
  children.add(child);
  return child;
}

async function closeChild(child) {
  await stop(child);
  children.delete(child);
  assert.equal(child.child.exitCode, 0, child.output());
}

async function measureCommand(api, type, id) {
  const replies = on(api.child, 'message', { signal: AbortSignal.timeout(5000), close: ['exit'] });
  api.child.send({ type, id });
  for await (const [message] of replies) if (message.type === type && message.id === id) return message;
  throw new Error(`API exited during measurement: ${api.output()}`);
}

try {
  const { rows: [{ total }] } = await pool.query('SELECT count(*)::int AS total FROM support_desk.accounts');
  assert.equal(total, 0, 'Use a fresh capstone database');
  await queue.waitUntilReady();
  assert.ok(Object.values(await queue.getJobCounts()).every(count => count === 0), 'Use a fresh capstone queue');

  const api = launch('api', { CAPSTONE_MEASURE: '1' });
  const call = requests((await ready(api)).url);
  assert.equal((await call('GET', '/ready')).status, 200);
  const password = 'disposable workload password';
  const alice = await call('POST', '/users/register', { body: { email: 'alice@example.test', password } });
  assert.equal(alice.status, 201);
  assert.equal((await call('POST', '/users/register', { body: { email: 'admin@example.test', password } })).status, 201);
  await pool.query("UPDATE support_desk.accounts SET role = 'admin' WHERE email = 'admin@example.test'");

  async function signIn(name) {
    const reply = await call('POST', '/auth/login', { body: { email: `${name}@example.test`, password } });
    assert.equal(reply.status, 200);
    return reply.body.token;
  }

  const ownerToken = await signIn('alice');
  const adminToken = await signIn('admin');
  launch('worker');

  async function create(title) {
    const reply = await call('POST', '/tickets', { token: ownerToken, body: { title, description } });
    assert.equal(reply.status, 201);
    return reply.body;
  }

  const readTickets = [];
  for (let i = 0; i < 4; i++) readTickets.push(await create(`Read fixture ${i + 1}`));
  const read = (ticket, token = ownerToken) => call('GET', `/tickets/${ticket.id}`, { token });
  const patch = (ticket, token = adminToken) => call('PATCH', `/admin/tickets/${ticket.id}/status`, { token, body: change });
  assert.equal((await read(readTickets[0], adminToken)).status, 404);
  assert.equal((await patch(readTickets[0], ownerToken)).status, 403);

  function checkTicket(reply, ticket, admin = false) {
    const expected = admin ? { ...ticket, ownerId: alice.body.id, status: change.status } : ticket;
    return reply.status === 200 && reply.body && Object.keys(reply.body).length === Object.keys(expected).length &&
      Object.entries(expected).every(([key, value]) => reply.body[key] === value);
  }

  async function observeDelivery(ticketIds) {
    const { rows } = await pool.query(`SELECT o.event_id, o.published_at IS NOT NULL AS published,
      r.attempts AS receipt_attempts,
      extract(epoch FROM r.delivered_at - o.created_at)::float * 1000 AS delivery_ms,
      extract(epoch FROM clock_timestamp() - o.created_at)::float * 1000 AS age_ms
      FROM support_desk.outbox AS o LEFT JOIN support_desk.delivery_receipts AS r USING (event_id)
      WHERE o.ticket_id = ANY ($1::int[])`, [ticketIds]);
    return rows;
  }

  async function waitForDelivery(ticketIds, sample = () => {}) {
    return until(async () => {
      const rows = await observeDelivery(ticketIds);
      sample(rows);
      if (rows.length !== ticketIds.length || rows.some(row => !row.published || row.receipt_attempts === null)) return false;
      const states = await Promise.all(rows.map(row => queue.getJobState(row.event_id)));
      return states.every(state => state === 'completed') && rows;
    }, 'outbox marks, BullMQ completion and delivery receipts', 20000);
  }

  const order = ['per-event', 'idle-only', 'idle-only', 'per-event'];
  print({ workload: { windows: order, concurrency, reads: ticketsPerWindow, writes: ticketsPerWindow, poolCapacity: pool.options.max } });
  for (const [index, pace] of order.entries()) {
    const id = index + 1;
    const tickets = [];
    for (let i = 0; i < ticketsPerWindow; i++) tickets.push(await create(`Window ${id}, ticket ${i + 1}`));
    const warmup = await create(`Window ${id}, warm-up`);
    const relay = launch('relay', { CAPSTONE_RELAY_PACE: pace });
    await ready(relay);
    for (const ticket of readTickets) assert.ok(checkTicket(await read(ticket), ticket));
    assert.ok(checkTicket(await patch(warmup), warmup, true));
    await waitForDelivery([warmup.id]);

    const operations = tickets.flatMap((ticket, i) => {
      const readTicket = readTickets[i % readTickets.length];
      return [
        { route: 'patch', perform: () => patch(ticket), check: reply => checkTicket(reply, ticket, true) },
        { route: 'get', perform: () => read(readTicket), check: reply => checkTicket(reply, readTicket) },
      ];
    });
    const ticketIds = tickets.map(ticket => ticket.id);
    let peakUnpublished = 0;
    let oldestUnpublishedMs = 0;
    const sample = rows => {
      const unpublished = rows.filter(row => !row.published);
      peakUnpublished = Math.max(peakUnpublished, unpublished.length);
      oldestUnpublishedMs = Math.max(oldestUnpublishedMs, ...unpublished.map(row => row.age_ms));
    };

    await measureCommand(api, 'measure-start', id);
    const started = performance.now();
    const { samples, elapsed } = await burst(operations);
    const http = summarizeMeasured(samples, elapsed);
    const { type, id: observationId, ...apiMetrics } = await measureCommand(api, 'measure-stop', id);
    const outcomes = {};
    for (const { outcome } of samples) outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    if (http.failures) {
      print({ window: id, pace, http, outcomes, api: apiMetrics });
      throw new Error('Measured HTTP responses failed their contracts');
    }
    const rows = await waitForDelivery(ticketIds, sample);
    const wallMs = performance.now() - started;
    assert.ok(rows.every(row => row.receipt_attempts === 1 && row.delivery_ms >= 0));
    assert.equal((await patch(tickets[0])).status, 409);
    const delivery = summarizeMeasured(rows.map(row => ({ ok: true, ms: row.delivery_ms })), wallMs);
    print({ window: id, pace, http, outcomes,
      getP95Ms: summarizeMeasured(samples.filter(row => row.route === 'get'), elapsed).p95Ms,
      patchP95Ms: summarizeMeasured(samples.filter(row => row.route === 'patch'), elapsed).p95Ms,
      api: apiMetrics,
      notices: { delivered: rows.length, drainMs: wallMs, p95Ms: delivery.p95Ms, peakUnpublished, oldestUnpublishedMs },
    });
    await closeChild(relay);
  }
} finally {
  const closed = await Promise.allSettled([...children].map(closeChild));
  await Promise.all([queue.close(), pool.end()]);
  for (const result of closed) if (result.status === 'rejected') throw result.reason;
}

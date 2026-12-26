import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { digestToken } from '../chapters/49-login-sessions-and-tokens/tokens.mjs';
import { openPool } from './db.mjs';
import { openQueue, publishNext } from './notices.mjs';
import { exited, ready, requests, start, stop, until } from './test-support.mjs';

const directory = fileURLToPath(new URL('.', import.meta.url));
const project = process.env.CAPSTONE_COMPOSE_PROJECT;
const exec = promisify(execFile);

function compose(...args) {
  return exec('docker', ['compose', '-p', project, ...args], { cwd: directory, timeout: 45000 });
}

test('commit, publish and recover a notice across real service-process restarts', { timeout: 120000 }, async () => {
  assert.match(project ?? '', /^node-by-node-capstone(?:-[a-z0-9-]+)?$/, 'Set CAPSTONE_COMPOSE_PROJECT for the fresh exercise stack');
  const pool = openPool();
  let queue;
  const children = [];
  const launch = (entry, role) => {
    const state = start(entry, role);
    children.push(state);
    return state;
  };
  async function rows(sql, params) { return (await pool.query(sql, params)).rows; }
  const eventRows = () => rows('SELECT * FROM support_desk.outbox');
  const receipts = () => rows('SELECT * FROM support_desk.delivery_receipts');
  const password = 'disposable learner password';
  let ownsRedis = false;

  try {
    assert.equal((await rows('SELECT count(*)::integer AS total FROM support_desk.accounts'))[0].total, 0,
      'Use a fresh capstone database');
    queue = openQueue();
    await queue.waitUntilReady();
    assert.ok(Object.values(await queue.getJobCounts()).every(count => count === 0), 'Use a fresh capstone queue');
    ownsRedis = true;
    await queue.close();
    queue = undefined;

    let api = launch('./serve.mjs', 'api');
    const { url } = await ready(api);
    let call = requests(url);
    const readyResponse = await call('GET', '/ready', { includeHeaders: true });
    assert.equal(readyResponse.status, 200);
    const requestId = readyResponse.headers['x-request-id'];
    assert.match(requestId ?? '', /^[a-f0-9-]{36}$/);
    const readinessLog = await until(() => api.output().split('\n').slice(0, -1)
      .filter(line => line.startsWith('{')).map(line => JSON.parse(line))
      .find(entry => entry.event === 'http.response' && entry.reqId === requestId), 'readiness request log');
    assert.equal(readinessLog.route, '/ready');
    assert.equal(readinessLog.statusCode, 200);
    for (const name of ['alice', 'bob', 'admin']) {
      assert.equal((await call('POST', '/users/register', { body: { email: `${name}@example.test`, password } })).status, 201);
    }
    await pool.query("UPDATE support_desk.accounts SET role = 'admin' WHERE email = 'admin@example.test'");
    async function signIn(name) {
      const result = await call('POST', '/auth/login', { body: { email: `${name}@example.test`, password } });
      assert.equal(result.status, 200);
      return result.body.token;
    }
    const alice = await signIn('alice');
    const bob = await signIn('bob');
    const admin = await signIn('admin');
    const expired = await signIn('alice');
    await pool.query("UPDATE support_desk.sessions SET expires_at = now() - interval '1 second' WHERE token_digest = $1",
      [digestToken(expired)]);
    const created = await call('POST', '/tickets', { token: alice, body: { title: 'Login issue', description: 'Cannot sign in' } });
    assert.equal(created.status, 201);
    for (const body of [{ title: 'No description' }, { title: 'Bad\0title', description: 'Cannot sign in' },
      { title: 'Login issue', description: 'Cannot sign in', ownerId: 1 }]) {
      assert.equal((await call('POST', '/tickets', { token: alice, body })).status, 400);
    }
    assert.equal((await call('GET', '/admin/tickets?q=%00', { token: admin })).status, 400);
    assert.equal((await call('POST', '/tickets', { body: {} })).status, 401, 'authenticate before validating');
    const { id } = created.body;
    const ticketPath = `/tickets/${id}`;
    const path = `/admin/tickets/${id}/status`;
    const change = { expectedStatus: 'open', status: 'in_progress' };
    const snapshot = () => rows('SELECT * FROM support_desk.tickets ORDER BY id');
    const beforeDenied = await snapshot();
    for (const token of [undefined, expired]) {
      assert.equal((await call('GET', ticketPath, { token })).status, 401);
      assert.equal((await call('PATCH', path, { token, body: change })).status, 401);
    }
    assert.deepEqual(await call('GET', ticketPath, { token: alice }), { status: 200, body: created.body });
    assert.deepEqual(Object.keys(created.body).sort(), ['description', 'id', 'status', 'title']);
    assert.equal((await call('GET', ticketPath, { token: bob })).status, 404);
    assert.equal((await call('PATCH', ticketPath, { token: bob, body: { title: 'Denied title' } })).status, 404);
    assert.equal((await call('DELETE', ticketPath, { token: bob })).status, 404);
    const forgedRole = { token: bob, headers: { 'x-user-role': 'admin' } };
    assert.equal((await call('GET', '/admin/tickets', forgedRole)).status, 403);
    assert.equal((await call('PATCH', path, { ...forgedRole, body: change })).status, 403);
    assert.equal((await call('PATCH', ticketPath, { token: alice, body: { title: 'Denied title', status: 'resolved' } })).status, 400);
    const adminList = await call('GET', '/admin/tickets', { token: admin });
    assert.equal(adminList.status, 200);
    assert.deepEqual(Object.keys(adminList.body.tickets[0]).sort(), ['description', 'id', 'ownerId', 'status', 'title']);
    assert.deepEqual(await snapshot(), beforeDenied, 'denied requests modified stored tickets');
    assert.equal((await call('PATCH', ticketPath, { token: alice, body: { title: 'Sign-in issue' } })).status, 200);
    assert.deepEqual(await rows(
      'SELECT updated_at > created_at AS edited FROM support_desk.tickets WHERE id = $1', [id]), [{ edited: true }]);
    assert.deepEqual(await eventRows(), []);

    // A failure to persist the intent must roll back the ticket write itself.
    await pool.query("ALTER TABLE support_desk.outbox ADD CONSTRAINT drill_reject_notice CHECK (status <> 'in_progress')");
    try {
      assert.equal((await call('PATCH', path, { token: admin, body: change })).status, 500);
      assert.equal((await call('GET', `/tickets/${id}`, { token: alice })).body.status, 'open');
      assert.deepEqual(await eventRows(), []);
    } finally {
      await pool.query('ALTER TABLE support_desk.outbox DROP CONSTRAINT drill_reject_notice');
    }

    await compose('stop', 'redis');
    assert.equal((await call('PATCH', path, { token: admin, body: change })).status, 200);
    const beforeStale = await snapshot();
    const eventsBeforeStale = await eventRows();
    assert.equal((await call('PATCH', path, { token: admin, body: change })).status, 409);
    assert.deepEqual(await snapshot(), beforeStale, 'stale request modified the stored ticket');
    assert.deepEqual(await eventRows(), eventsBeforeStale, 'stale request changed the outbox');
    let events = await eventRows();
    assert.equal(events.length, 1);
    const { event_id: eventId } = events[0];
    assert.equal(events[0].published_at, null);
    const offlineRelay = launch('./serve.mjs', 'relay');
    await ready(offlineRelay);
    await until(async () => {
      const [event] = await eventRows();
      return event.attempts > 0 && event.claim_token === null;
    }, 'failed Redis publication to release its claim');
    await stop(offlineRelay);
    assert.equal(offlineRelay.child.exitCode, 0, offlineRelay.output());
    assert.equal((await eventRows())[0].published_at, null);
    await stop(api);
    assert.equal(api.child.exitCode, 0, api.output());
    api = launch('./serve.mjs', 'api');
    call = requests((await ready(api)).url);
    assert.deepEqual(await call('GET', `/tickets/${id}`, { token: alice }), {
      status: 200, body: { id, title: 'Sign-in issue', description: 'Cannot sign in', status: 'in_progress' },
    });
    assert.equal((await eventRows())[0].event_id, eventId);

    await compose('up', '-d', '--wait', '--wait-timeout', '45', 'redis');
    queue = openQueue();
    await queue.waitUntilReady();
    await until(async () => (await rows(
      'SELECT next_attempt_at <= now() AS due FROM support_desk.outbox WHERE event_id = $1', [eventId],
    ))[0].due, 'retry deadline');
    const crashedRelay = launch('./recovery-child.mjs', 'relay-crash');
    await until(() => exited(crashedRelay), 'relay crash');
    assert.equal(crashedRelay.child.exitCode, 77, crashedRelay.output());
    const job = await queue.getJob(eventId);
    assert.ok(job, 'Redis retains the accepted job');
    assert.equal(await job.getState(), 'waiting');
    assert.deepEqual(Object.keys(job.data).sort(), ['eventId', 'ownerId', 'status', 'ticketId']);
    assert.equal((await eventRows())[0].published_at, null);

    const attemptsBeforeRestart = (await eventRows())[0].attempts;
    const relays = [launch('./serve.mjs', 'relay'), launch('./serve.mjs', 'relay')];
    await Promise.all(relays.map(ready));
    await until(async () => (await eventRows())[0].published_at, 'replacement relay to publish the existing event');
    assert.equal(await queue.getWaitingCount(), 1, 'republication keeps one waiting job for the event');
    assert.equal((await eventRows())[0].attempts, attemptsBeforeRestart + 1, 'only one relay may claim the event');
    for (const relay of relays) {
      await stop(relay);
      assert.equal(relay.child.exitCode, 0, relay.output());
    }

    const crashedWorker = launch('./recovery-child.mjs', 'worker-crash');
    await until(() => exited(crashedWorker), 'worker crash');
    assert.equal(crashedWorker.child.exitCode, 77, crashedWorker.output());
    assert.equal((await receipts())[0].attempts, 1);
    assert.equal(await job.getState(), 'active');

    const worker = launch('./recovery-child.mjs', 'worker-replacement');
    await ready(worker);
    await until(() => worker.messages.some(message => message.stalled === eventId), 'BullMQ stalled event');
    await until(async () => (await job.getState()) === 'completed', 'recovery to complete the job');
    const delivered = await receipts();
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0].event_id, eventId);
    assert.equal(delivered[0].attempts, 2);

    const invalid = await queue.add('ticket-status-email', { ...job.data, internalNote: 'synthetic private field' },
      { jobId: 'bad-job', attempts: 3 });
    await until(async () => (await invalid.getState()) === 'failed', 'invalid job rejection');
    assert.equal((await queue.getJob(invalid.id)).attemptsMade, 1);
    assert.equal((await receipts())[0].attempts, 2, 'rejected fields must never reach the sender');
    await stop(worker);
    assert.equal(worker.child.exitCode, 0, worker.output());

    await queue.close();
    queue = undefined;
    await compose('stop', 'redis');
    assert.equal((await call('PATCH', path, {
      token: admin, body: { expectedStatus: 'in_progress', status: 'resolved' },
    })).status, 200);
    const failingRelay = launch('./serve.mjs', 'relay');
    await ready(failingRelay);
    const exhausted = await until(async () => (await eventRows()).find(event =>
      event.status === 'resolved' && event.attempts === 6 && event.claim_token === null),
    'publication retry budget to be exhausted', 40000);
    assert.equal(exhausted.published_at, null);
    await stop(failingRelay);
    // Make the timestamp due again to isolate the attempt limit from the backoff.
    await pool.query('UPDATE support_desk.outbox SET next_attempt_at = now() WHERE event_id = $1',
      [exhausted.event_id]);
    assert.equal(await publishNext(pool, {
      add() { assert.fail('the exhausted event was published again'); },
    }), false);
    assert.equal((await receipts()).length, 1);
    assert.equal((await call('POST', '/auth/logout', { token: alice })).status, 204);
    assert.equal((await call('GET', `/tickets/${id}`, { token: alice })).status, 401);
  } finally {
    for (const child of children.reverse()) await stop(child);
    await queue?.close();
    await pool.end();
    if (ownsRedis) await compose('up', '-d', 'redis');
  }
});

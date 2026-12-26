import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { buildApp } from './app.mjs';
import { openPool } from './db.mjs';
import { createSender, openQueue, openWorker, publishNext } from './notices.mjs';
import { ready, requests, start, stop, until } from './test-support.mjs';

const exec = promisify(execFile);
const directory = fileURLToPath(new URL('.', import.meta.url));
const database = 'support_desk_capstone';
const user = 'desk_capstone';

async function databaseCommand(service, command, flags, input) {
  const child = exec('docker', ['compose', '-p', process.env.CAPSTONE_COMPOSE_PROJECT,
    'exec', '-T', service, command, '-U', user, '-d', database, ...flags],
  { cwd: directory, encoding: 'buffer', maxBuffer: 1024 * 1024, timeout: 20000 });
  // A rejected archive may make the destination close stdin early. Use its exit status.
  child.child.stdin.on('error', () => {});
  child.child.stdin.end(input);
  return (await child).stdout;
}

const events = async pool => (await pool.query(
  'SELECT event_id, ticket_id, status, attempts, published_at FROM support_desk.outbox ORDER BY ticket_id')).rows;
const receipts = async pool => (await pool.query(
  'SELECT event_id, ticket_id, status, attempts FROM support_desk.delivery_receipts ORDER BY ticket_id')).rows;

test('restore a checked PostgreSQL backup and recover missing notices on a fresh queue', { timeout: 90000 }, async t => {
  assert.match(process.env.CAPSTONE_COMPOSE_PROJECT ?? '', /^node-by-node-capstone(?:-[a-z0-9-]+)?$/,
    'Set CAPSTONE_COMPOSE_PROJECT for the fresh exercise stack');
  const archiveDir = await mkdtemp(join(tmpdir(), 'desk-restore-'));
  t.after(() => rm(archiveDir, { recursive: true, force: true }));
  const source = openPool();
  const destination = openPool(undefined, { restore: true });
  const sourceApp = buildApp(source);
  const processes = [];
  function launch(role) {
    const state = start('./serve.mjs', role, 'restore');
    processes.push(state);
    return state;
  }
  const sourceQueue = openQueue();
  const restoredQueue = openQueue({ restore: true });
  t.after(async () => {
    const exits = await Promise.allSettled(processes.map(state => stop(state)));
    const results = await Promise.allSettled([
      sourceApp.close(), sourceQueue.close(), restoredQueue.close(),
    ]);
    await Promise.all([source.end(), destination.end()]);
    for (const result of [...exits, ...results]) if (result.status === 'rejected') throw result.reason;
    for (const state of processes) assert.equal(state.child.exitCode, 0, state.output());
  });

  const sourceGet = requests(await sourceApp.listen({ host: '127.0.0.1', port: 0 }));
  const restoredGet = requests((await ready(launch('api'))).url);
  const hasRestoredSchema = async () => (await destination.query(
    "SELECT to_regnamespace('support_desk') IS NOT NULL AS present")).rows[0].present;
  assert.equal(await hasRestoredSchema(), false, 'Use a fresh restore database with an empty schema');
  assert.equal((await restoredGet('GET', '/ready')).status, 503);
  assert.equal((await source.query('SELECT count(*)::int AS total FROM support_desk.accounts')).rows[0].total, 0,
    'Use a fresh source database');
  await Promise.all([sourceQueue.waitUntilReady(), restoredQueue.waitUntilReady()]);
  for (const queue of [sourceQueue, restoredQueue]) {
    assert.ok(Object.values(await queue.getJobCounts()).every(count => count === 0), 'Use fresh queues');
  }

  const password = 'disposable restore password';
  const tokens = {};
  for (const name of ['alice', 'bob', 'admin']) {
    const body = { email: `${name}@example.test`, password };
    assert.equal((await sourceGet('POST', '/users/register', { body })).status, 201);
    const signedIn = await sourceGet('POST', '/auth/login', { body });
    assert.equal(signedIn.status, 200);
    tokens[name] = signedIn.body.token;
  }
  await source.query("UPDATE support_desk.accounts SET role = 'admin' WHERE email = 'admin@example.test'");

  async function createTicket(call, title) {
    const reply = await call('POST', '/tickets', { token: tokens.alice, body: { title, description: 'restore drill' } });
    assert.equal(reply.status, 201);
    return reply.body.id;
  }
  async function advance(id) {
    assert.equal((await sourceGet('PATCH', `/admin/tickets/${id}/status`, {
      token: tokens.admin, body: { expectedStatus: 'open', status: 'in_progress' },
    })).status, 200);
  }

  const deliveredTicket = await createTicket(sourceGet, 'Delivered before backup');
  await advance(deliveredTicket);
  assert.equal(await publishNext(source, sourceQueue), true);
  const [delivered] = await events(source);
  const sourceWorker = openWorker(createSender(source));
  try {
    await until(async () => (await sourceQueue.getJobState(delivered.event_id)) === 'completed', 'source delivery');
  } finally {
    await sourceWorker.close();
  }

  const lostJobTicket = await createTicket(sourceGet, 'Published without receipt');
  await advance(lostJobTicket);
  assert.equal(await publishNext(source, sourceQueue), true);
  const pendingTicket = await createTicket(sourceGet, 'Pending publication');
  await advance(pendingTicket);
  const snapshot = await events(source);
  const [, lostJob, pending] = snapshot;
  assert.deepEqual(snapshot.map(event => [event.ticket_id, Boolean(event.published_at)]), [
    [deliveredTicket, true], [lostJobTicket, true], [pendingTicket, false],
  ]);
  assert.equal(await sourceQueue.getJobState(lostJob.event_id), 'waiting');
  const originalReceipts = await receipts(source);
  assert.deepEqual(originalReceipts.map(receipt => receipt.event_id), [delivered.event_id]);

  const archivePath = join(archiveDir, 'support-desk.dump');
  const dumpedAt = performance.now();
  await writeFile(archivePath, await databaseCommand('postgres', 'pg_dump', ['--format=custom']), { mode: 0o600 });
  const archive = await readFile(archivePath);
  const dumpMs = performance.now() - dumpedAt;
  assert.equal(archive.subarray(0, 5).toString(), 'PGDMP');
  const archiveList = await databaseCommand('restore-postgres', 'pg_restore', ['--list'], archive);
  assert.match(archiveList.toString(), /TABLE DATA support_desk outbox/);
  const afterBackup = await createTicket(sourceGet, 'Created after backup');

  const restoreOptions = ['--single-transaction', '--no-owner', '--no-acl'];
  await assert.rejects(
    databaseCommand('restore-postgres', 'pg_restore', restoreOptions, archive.subarray(0, -128)),
    error => error.code === 1 && /end of file|read from input|compressed data/i.test(error.stderr.toString()),
    'A truncated archive must fail due to an archive read error');
  assert.equal(await hasRestoredSchema(), false);
  const startedRestore = performance.now();
  await databaseCommand('restore-postgres', 'pg_restore', restoreOptions, archive);
  const restoreMs = performance.now() - startedRestore;
  assert.equal((await restoredGet('GET', '/ready')).status, 200);
  assert.equal((await restoredGet('GET', `/tickets/${deliveredTicket}`, { token: tokens.alice })).body.status, 'in_progress');
  assert.equal((await restoredGet('GET', `/tickets/${deliveredTicket}`, { token: tokens.bob })).status, 404);
  assert.equal((await restoredGet('GET', `/tickets/${afterBackup}`, { token: tokens.alice })).status, 404);
  const nextId = await createTicket(restoredGet, 'Created after restore');
  assert.equal(nextId, afterBackup, 'The archive restored the identity sequence at the backup point');
  const edited = await restoredGet('PATCH', `/tickets/${deliveredTicket}`, { token: tokens.alice, body: { title: 'Edited after restore' } });
  assert.equal(edited.status, 200);
  assert.equal((await destination.query('SELECT updated_at > created_at AS edited FROM support_desk.tickets WHERE id = $1', [deliveredTicket])).rows[0].edited, true);
  assert.deepEqual(await events(destination), snapshot);
  assert.deepEqual(await receipts(destination), originalReceipts);

  const replaySql = await readFile(join(directory, 'replay-unreceived.sql'));
  async function replay(eventId) {
    const result = await databaseCommand('restore-postgres', 'psql', [
      '-XAtq', '-v', 'ON_ERROR_STOP=1', '-v', `replay_event=${eventId}`,
    ], replaySql);
    return result.toString().trim();
  }
  assert.equal(await replay(delivered.event_id), '');
  assert.equal(await replay(pending.event_id), '');
  assert.equal(await replay(lostJob.event_id), lostJob.event_id);
  assert.equal(await replay(lostJob.event_id), '');
  await ready(launch('relay'));
  launch('worker');
  for (const event of [pending, lostJob]) {
    await until(async () => (await restoredQueue.getJobState(event.event_id)) === 'completed', 'restored delivery');
  }
  await until(async () => (await events(destination)).every(event => event.published_at), 'restored publication markers');
  assert.equal(await restoredQueue.getJobState(delivered.event_id), 'unknown');
  assert.deepEqual((await receipts(destination)).map(receipt => [receipt.event_id, receipt.attempts]),
    snapshot.map(event => [event.event_id, 1]));
  assert.deepEqual(await events(source), snapshot, 'Recovery only changed the isolated destination');
  assert.equal(await sourceQueue.getJobState(lostJob.event_id), 'waiting');
  t.diagnostic(`Archive ${archive.length} bytes. Dump command ${Math.round(dumpMs)} ms. Restore command ${Math.round(restoreMs)} ms.`);
  t.diagnostic('Partial archive rolled back. Replayed one missing published job and delivered one pending event. No duplicate receipt.');
});

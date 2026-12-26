import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { requests, until } from './test-support.mjs';

const exec = promisify(execFile);
const project = process.env.CAPSTONE_COMPOSE_PROJECT;
assert.match(project ?? '', /^node-by-node-capstone-deploy-[a-z0-9-]+$/, 'Use a fresh disposable deployment project');

async function docker(...args) {
  return (await exec('docker', args, { cwd: import.meta.dirname, timeout: 45000 })).stdout.trim();
}
const compose = (...args) => docker('compose', '-p', project, ...args);
const sql = statement => compose('exec', '-T', 'postgres', 'psql', '-XqAt', '-v', 'ON_ERROR_STOP=1',
  '-U', 'desk_capstone', '-d', 'support_desk_capstone', '-c', statement);
const call = requests('http://127.0.0.1:3086');

assert.equal(await compose('port', 'api', '3086'), '127.0.0.1:3086');
for (const service of ['postgres', 'redis']) {
  const id = await compose('ps', '-q', service);
  const ports = JSON.parse(await docker('inspect', '-f', '{{json .NetworkSettings.Ports}}', id));
  assert.ok(Object.values(ports ?? {}).every(binding => binding === null), `${service} has a published port`);
}
for (const service of ['api', 'relay', 'worker']) {
  const uid = await compose('exec', '-T', service, 'node', '-p', 'process.getuid()');
  assert.ok(Number(uid) > 0, `${service} runs as root`);
}
assert.equal(await sql('SELECT count(*) FROM support_desk.accounts'), '0', 'Use a fresh database');
const jobCounts = await compose('exec', '-T', 'relay', 'node', '--input-type=module', '-e', `
  import { openQueue } from './notices.mjs';
  const queue = openQueue({ compose: true });
  try { console.log(JSON.stringify(await queue.getJobCounts())); }
  finally { await queue.close(); }
`);
assert.ok(Object.values(JSON.parse(jobCounts)).every(count => count === 0), 'Use a fresh queue');
assert.equal((await call('GET', '/ready')).status, 200);

const password = 'disposable deployment password';
const tokens = {};
for (const name of ['alice', 'admin']) {
  const body = { email: `${name}@example.test`, password };
  assert.equal((await call('POST', '/users/register', { body })).status, 201);
  const login = await call('POST', '/auth/login', { body });
  assert.equal(login.status, 200);
  tokens[name] = login.body.token;
}
await sql("UPDATE support_desk.accounts SET role = 'admin' WHERE email = 'admin@example.test'");
const created = await call('POST', '/tickets', {
  token: tokens.alice, body: { title: 'Deployment check', description: 'Synthetic ticket' },
});
assert.equal(created.status, 201);
const path = `/tickets/${created.body.id}`;
const change = { expectedStatus: 'open', status: 'in_progress' };
assert.equal((await call('GET', path, { token: tokens.admin })).status, 404);

await compose('stop', 'redis');
try {
  assert.equal((await call('GET', '/ready')).status, 200);
  assert.equal((await call('PATCH', `/admin${path}/status`, { token: tokens.admin, body: change })).status, 200);
  await until(async () => await sql(`
    SELECT published_at IS NULL AND attempts > 0 FROM support_desk.outbox`) === 't', 'a retained outbox event');
} finally {
  await compose('up', '-d', '--wait', '--wait-timeout', '30', 'redis');
}
await until(async () => await sql(`SELECT count(*) FROM support_desk.outbox AS o
  JOIN support_desk.delivery_receipts AS r USING (event_id)
  WHERE o.published_at IS NOT NULL AND r.attempts = 1`) === '1', 'delivery after Redis returns');

const apiId = await compose('ps', '-q', 'api');
await compose('stop', '-t', '5', 'api');
assert.equal(await docker('inspect', '-f', '{{.State.ExitCode}}', apiId), '0');
await compose('up', '-d', '--wait', '--wait-timeout', '30', 'api');
assert.deepEqual(await call('GET', path, { token: tokens.alice }), {
  status: 200, body: { ...created.body, status: 'in_progress' },
});
console.log('PASS: loopback API, private dependencies, non-root services, Redis recovery and graceful API restart');

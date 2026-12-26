import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { issueToken } from '../49-login-sessions-and-tokens/tokens.mjs';
import { responseShape } from './compare-fastify.mjs';
import { contract } from './contract.mjs';

const { PGHOST, PGPORT, PGUSER, PGDATABASE, PGPASSWORD } = process.env;
if (process.argv.length !== 2 || PGHOST !== '127.0.0.1' ||
    PGPORT !== '55432' || PGUSER !== 'desk_local' ||
    PGDATABASE !== 'support_desk' || !PGPASSWORD) {
  console.error('SETUP: use the disposable Chapter 29 PostgreSQL instance at 127.0.0.1:55432');
  process.exit(2);
}

let pool;
let fixturesReady = false;
const schemas = [];
const apps = [];
const now = () => Date.UTC(2026, 10, 28);

async function fixture(schema, schemaUrl, createSchema = '') {
  const sql = await readFile(schemaUrl, 'utf8');
  // These names come from the chapter fixtures. CREATE SCHEMA without IF NOT
  // EXISTS prevents the checker from taking ownership of an existing schema.
  await pool.query(createSchema + sql);
  schemas.push(schema);
  await pool.query(`INSERT INTO ${schema}.accounts (id, role) VALUES (1, 'user'), (2, 'user'), (9, 'admin')`);
  const tokens = new Map();
  for (const id of [1, 2, 9]) {
    const session = issueToken(now());
    await pool.query(
      `INSERT INTO ${schema}.sessions (account_id, token_digest, expires_at) VALUES ($1, $2, $3)`,
      [id, session.digest, session.expiresAt],
    );
    tokens.set(id, session.token);
  }
  const ticket = await pool.query(`INSERT INTO ${schema}.tickets (id, owner_id, title, description, internal_note)
    OVERRIDING SYSTEM VALUE VALUES (101, 1, 'Login issue', 'Cannot sign in', 'private fixture note') RETURNING id`);
  return { id: ticket.rows[0].id, tokens };
}

async function verifyReplies({ app, id, tokens }, path, method, examples) {
  const operation = contract.paths[path][method];
  for (const { label, status, actor, pathId = id, payload, body } of examples) {
    const options = { method: method.toUpperCase(), url: path.replace('{id}', pathId) };
    if (actor) options.headers = { authorization: `Bearer ${tokens.get(actor)}` };
    if (payload) options.payload = payload;
    const reply = await app.inject(options);
    assert.equal(reply.statusCode, status, `${label}: status`);
    assert.match(reply.headers['content-type'], /^application\/json\b/, `${label}: content type`);
    const schema = responseShape(contract, operation, String(status));
    assert.ok(schema, `${label}: ${status} is missing a documented JSON shape`);
    const data = reply.json();
    assert.deepEqual(Object.keys(data).sort(), [...schema.required].sort(), `${label}: response fields`);
    for (const [key, { type, enum: values }] of Object.entries(schema.properties)) {
      if (type === 'integer') assert.ok(Number.isSafeInteger(data[key]), `${label}: ${key} must be an integer`);
      if (type === 'string') assert.equal(typeof data[key], 'string', `${label}: ${key} must be a string`);
      if (values) assert.ok(values.includes(data[key]), `${label}: ${key} outside the documented enum`);
    }
    if (body) assert.deepEqual(data, body, `${label}: returned ticket`);
  }
}

try {
  const { default: pg } = await import('pg');
  pool = new pg.Pool({ max: 2, connectionTimeoutMillis: 2500, statement_timeout: 5000 });
  const { rows: [{ server_version_num: version }] } = await pool.query({
    text: 'SHOW server_version_num',
    query_timeout: 6_000,
  });
  assert.equal(Math.floor(Number(version) / 10000), 18, 'PostgreSQL 18 is required');
  const { buildApp: buildOwnerApp } = await import('../51-support-desk-crud/app.mjs');
  const { buildApp: buildAdminApp } = await import('../52-administrative-workflows/app.mjs');
  const owner = await fixture('desk_ch51_lab', new URL('../51-support-desk-crud/schema.sql', import.meta.url));
  const admin = await fixture('desk_ch52_lab', new URL('../52-administrative-workflows/schema.sql', import.meta.url),
    'CREATE SCHEMA desk_ch52_lab;\n');
  fixturesReady = true;
  owner.app = buildOwnerApp({ pool, now });
  apps.push(owner.app);
  admin.app = buildAdminApp({ pool, now });
  apps.push(admin.app);
  const publicTicket = { title: 'Login issue', description: 'Cannot sign in', status: 'open' };
  await verifyReplies(owner, '/tickets/{id}', 'get', [
    { label: 'owner read', status: 200, actor: 1, body: { id: owner.id, ...publicTicket } },
    { label: 'invalid ID', status: 400, actor: 1, pathId: 2147483648 },
    { label: 'missing session', status: 401 },
    { label: 'other owner', status: 404, actor: 2 },
  ]);
  const change = { expectedStatus: 'open', status: 'in_progress' };
  await verifyReplies(admin, '/admin/tickets/{id}/status', 'patch', [
    { label: 'missing admin session', status: 401, payload: change },
    { label: 'non-admin change', status: 403, actor: 1, payload: change },
    { label: 'missing expected status', status: 400, actor: 9, payload: { status: 'in_progress' } },
    { label: 'admin change', status: 200, actor: 9, payload: change,
      body: { ...publicTicket, id: admin.id, ownerId: 1, status: 'in_progress' } },
    { label: 'stale change', status: 409, actor: 9, payload: change },
  ]);
} catch (error) {
  const stage = fixturesReady ? 'FAIL' : 'SETUP';
  console.error(`${stage}: PostgreSQL-backed contract: ${error.message}`);
  process.exitCode = fixturesReady ? 1 : 2;
} finally {
  for (const app of apps) {
    try { await app.close(); }
    catch (error) {
      console.error(`App cleanup: ${error.message}`);
      process.exitCode = 1;
    }
  }
  for (const schema of schemas) {
    await pool.query(`DROP SCHEMA ${schema} CASCADE`).catch(error => {
      console.error(`Schema cleanup: ${error.message}`);
      process.exitCode = 1;
    });
  }
  try { await pool?.end(); }
  catch (error) {
    console.error(`Pool cleanup: ${error.message}`);
    process.exitCode = 1;
  }
}
if (!process.exitCode) console.log('PASS: nine documented responses from the original PostgreSQL-backed adapters');

import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createTicketRepository } from './db.mjs';

function stub({ update = { rowCount: 1, rows: [{ id: 101, title: 'Printer offline', status: 'in_progress' }] }, failEvent = false, loseConnection = false } = {}) {
  const calls = [];
  let released = false;
  const client = Object.assign(new EventEmitter(), {
    async query(sql, values = []) {
      calls.push({ sql: sql.trim(), values });
      if (sql.startsWith('UPDATE') && loseConnection) {
        const error = new Error('connection lost');
        await new Promise(resolve => setImmediate(() => { client.emit('error', error); resolve(); }));
        throw error;
      }
      if (sql.startsWith('UPDATE')) return update;
      if (sql.startsWith('SELECT 1')) return { rowCount: 1, rows: [{ '?column?': 1 }] };
      if (sql.startsWith('INSERT') && failEvent) throw new Error('event constraint');
      return { rowCount: 1, rows: [] };
    },
    release(destroy) { calls.push({ sql: 'RELEASE', destroy }); released = true; },
  });
  const pool = {
    connect: async () => client,
    query: async (sql, values) => {
      calls.push({ sql, values });
      return { rows: [{ id: 101, title: 'Printer offline', status: 'open' }] };
    },
  };
  return { pool, calls, get released() { return released; } };
}

test('read uses a parameterized owner predicate', async () => {
  const s = stub();
  const row = await createTicketRepository(s.pool).getForOwner(101, 1);
  assert.equal(row.id, 101);
  assert.match(s.calls[0].sql, /owner_id = \$2/);
  assert.deepEqual(s.calls[0].values, [101, 1]);
});

test('two writes share one checked-out client and commit', async () => {
  const s = stub();
  const result = await createTicketRepository(s.pool).changeStatus(101, 1, 'in_progress');
  assert.equal(result.kind, 'updated');
  assert.deepEqual(s.calls.map(x => x.sql.split(/\s+/)[0]), ['BEGIN', 'UPDATE', 'INSERT', 'COMMIT', 'RELEASE']);
  assert.deepEqual(s.calls[1].values, [101, 1, 'open', 'in_progress']);
  assert.match(s.calls[1].sql, /owner_id = \$2 AND status = \$3/);
  assert.equal(s.released, true);
});

test('zero-row update rolls back without audit write', async () => {
  const s = stub({ update: { rowCount: 0, rows: [] } });
  const result = await createTicketRepository(s.pool).changeStatus(101, 1, 'in_progress');
  assert.equal(result.kind, 'conflict');
  assert.deepEqual(s.calls.map(x => x.sql.split(/\s+/)[0]), ['BEGIN', 'UPDATE', 'SELECT', 'ROLLBACK', 'RELEASE']);
});

test('audit error rolls back and releases the client', async () => {
  const s = stub({ failEvent: true });
  await assert.rejects(createTicketRepository(s.pool).changeStatus(101, 1, 'in_progress'), /event constraint/);
  assert.deepEqual(s.calls.map(x => x.sql.split(/\s+/)[0]), ['BEGIN', 'UPDATE', 'INSERT', 'ROLLBACK', 'RELEASE']);
  assert.equal(s.released, true);
});

test('a connection lost mid-transaction rejects and discards the client', async () => {
  const s = stub({ loseConnection: true });
  await assert.rejects(createTicketRepository(s.pool).changeStatus(101, 1, 'in_progress'), /connection lost/);
  assert.deepEqual(s.calls.at(-1), { sql: 'RELEASE', destroy: true });
});

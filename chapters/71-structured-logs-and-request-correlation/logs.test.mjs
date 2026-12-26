import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createCorrelation } from './correlation.mjs';
import { createDeskServer } from './http-demo.mjs';
import { cases } from './cases.mjs';

for (const scenario of cases) {
  test(scenario.name, () => scenario.run(createCorrelation));
}

test('real overlapping loopback HTTP requests correlate and reject caller ID', async () => {
  const logs = [];
  const tracer = createCorrelation({ write: line => logs.push(JSON.parse(line)) });
  const server = createDeskServer(tracer);
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const root = `http://127.0.0.1:${server.address().port}`;
    const [first, second, missing] = await Promise.all([
      fetch(`${root}/tickets/1`, { headers: { 'x-request-id': 'spoofed', authorization: 'Bearer example-secret' } }),
      fetch(`${root}/tickets/2`),
      fetch(`${root}/no-route`)
    ]);
    assert.deepEqual([first.status, second.status, missing.status], [200, 200, 404]);
    const ids = [first, second, missing].map(r => r.headers.get('x-request-id'));
    assert.equal(new Set(ids).size, 3);
    assert.ok(ids.every(id => /^[0-9a-f-]{36}$/.test(id)));
    assert.equal(logs.length, 5);
    assert.deepEqual(logs.filter(l => l.ticketId === 1).map(l => l.reqId), [ids[0], ids[0]]);
    assert.deepEqual(logs.filter(l => l.ticketId === 2).map(l => l.reqId), [ids[1], ids[1]]);
    assert.equal(logs.find(l => l.event === 'request.rejected').reqId, ids[2]);
    assert.equal(JSON.stringify(logs).includes('example-secret'), false);
    assert.equal(JSON.stringify(logs).includes('spoofed'), false);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

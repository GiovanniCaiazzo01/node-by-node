import assert from 'node:assert/strict';

export function verifyMetrics(createRequestMetrics) {
  assert.equal(typeof createRequestMetrics, 'function');
  const metrics = createRequestMetrics();
  assert.equal(typeof metrics.record, 'function');
  assert.equal(typeof metrics.snapshot, 'function');
  for (let id = 1; id <= 100; id++) {
    metrics.record({ method: 'GET', path: `/tickets/${id}`, statusCode: 200, durationMs: id === 1 ? 5 : 25 });
  }
  metrics.record({ method: 'GET', path: '/tickets/2', statusCode: 404, durationMs: 600 });
  metrics.record({ method: 'POST', path: '/tickets', statusCode: 201, durationMs: 20 });
  metrics.record({
    method: 'GET', path: '/missing/customer-123', statusCode: 404, durationMs: 3,
    headers: { authorization: 'private-header-value' }, body: 'private-body-value',
  });
  const snap = metrics.snapshot();
  assert.deepEqual(snap.boundariesMs, [5, 20, 100, 500]);
  assert.equal(snap.series.length, 4, 'only four fixed route/status combinations, not 100 raw ticket IDs');
  const find = (route, statusClass) => snap.series.find(x => x.route === route && x.statusClass === statusClass);
  assert.deepEqual(find('GET /tickets/:id', '2xx'), {
    route: 'GET /tickets/:id', statusClass: '2xx', count: 100,
    sumMs: 2480, buckets: [1, 0, 99, 0, 0]
  });
  assert.deepEqual(find('GET /tickets/:id', '4xx')?.buckets, [0, 0, 0, 0, 1]);
  assert.deepEqual(find('POST /tickets', '2xx'), {
    route: 'POST /tickets', statusClass: '2xx', count: 1, sumMs: 20, buckets: [0, 1, 0, 0, 0],
  }, 'track POST durations as well as counts');
  assert.equal(find('other', '4xx')?.count, 1);
  const serialized = JSON.stringify(snap);
  assert.ok(!serialized.includes('customer-123'), 'do not use raw URL labels');
  assert.ok(!serialized.includes('private-header-value'), 'do not retain request headers');
  assert.ok(!serialized.includes('private-body-value'), 'do not retain request bodies');

  const original = structuredClone(snap);
  Reflect.set(snap.boundariesMs, 0, 999);
  const tickets = find('GET /tickets/:id', '2xx');
  Reflect.set(tickets.buckets, 0, 999);
  Reflect.set(tickets, 'count', 0);
  Reflect.set(snap.series, 'length', 0);

  const record = { method: 'GET', path: '/tickets/1', statusCode: 200, durationMs: 3 };
  for (const [label, changes] of [
    ['method must be a string', { method: null }],
    ['path must be a string', { path: 1 }],
    ['status must be an integer', { statusCode: 200.5 }],
    ['status must be at least 100', { statusCode: 99 }],
    ['status must be at most 599', { statusCode: 600 }],
    ['duration must be finite', { durationMs: NaN }],
    ['duration cannot be infinite', { durationMs: Infinity }],
    ['duration must be nonnegative', { durationMs: -1 }],
  ]) {
    assert.throws(() => metrics.record({ ...record, ...changes }), TypeError, label);
  }
  const current = metrics.snapshot();
  assert.deepEqual(current.boundariesMs, original.boundariesMs, 'snapshot boundaries must be independent');
  assert.equal(current.series.length, original.series.length, 'invalid observations and snapshot edits must not change the series');
  for (const row of original.series) {
    assert.deepEqual(current.series.find(x => x.route === row.route && x.statusClass === row.statusClass), row);
  }
  const beforeNextRecord = structuredClone(current);
  metrics.record(record);
  assert.deepEqual(current, beforeNextRecord, 'a later observation must not change an earlier snapshot');
  assert.deepEqual(metrics.snapshot().series.find(x => x.route === 'GET /tickets/:id' && x.statusClass === '2xx'), {
    route: 'GET /tickets/:id', statusClass: '2xx', count: 101,
    sumMs: 2483, buckets: [2, 0, 99, 0, 0],
  }, 'a later observation must still appear in new snapshots');

  const edges = createRequestMetrics();
  for (const durationMs of [0, 5, 5.5, 20, 100, 500, 501]) edges.record({ ...record, durationMs });
  for (const path of ['/tickets/0', '/tickets/01', '/tickets/1?debug=1', '/tickets/abc']) {
    edges.record({ ...record, path, statusCode: 302 });
  }
  edges.record({ ...record, method: 'POST', statusCode: 302 });
  edges.record({ ...record, method: 'POST', path: '/tickets?debug=1', statusCode: 302 });
  const longestTicketPath = '/tickets/'.padEnd(2048, '9');
  edges.record({ ...record, path: longestTicketPath, statusCode: 100 });
  edges.record({ ...record, path: longestTicketPath + '9', statusCode: 599 });
  const series = edges.snapshot().series;
  assert.equal(series.length, 4, 'record only the matching route/status groups');
  assert.deepEqual(series.find(x => x.route === 'GET /tickets/:id' && x.statusClass === '2xx'), {
    route: 'GET /tickets/:id', statusClass: '2xx', count: 7, sumMs: 1131.5, buckets: [2, 2, 1, 1, 1],
  });
  assert.equal(series.find(x => x.route === 'other' && x.statusClass === '3xx')?.count, 6,
    'only the exact method and ticket path qualify for the ticket route');
  assert.equal(series.find(x => x.route === 'GET /tickets/:id' && x.statusClass === '1xx')?.count, 1,
    'a ticket path at the classification limit still matches and status 100 belongs to 1xx');
  assert.equal(series.find(x => x.route === 'other' && x.statusClass === '5xx')?.count, 1,
    'oversized paths use the other label and status 599 belongs to 5xx');
}

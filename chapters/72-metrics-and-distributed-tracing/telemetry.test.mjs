import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTraceparent, createTraceRecorder } from './trace.mjs';
import { createRequestMetrics } from './solution.mjs';
import { verifyMetrics } from './cases.mjs';
import { runHttpDemo } from './demo-http.mjs';

const valid = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
test('W3C version 00 accepts a valid parent and rejects all-zero IDs', () => {
  assert.deepEqual(parseTraceparent(valid), {
    traceId: '4bf92f3577b34da6a3ce929d0e0e4736', spanId: '00f067aa0ba902b7', flags: '01'
  });
  for (const invalid of [undefined, '', '00-' + '0'.repeat(32) + '-00f067aa0ba902b7-01',
    '00-4bf92f3577b34da6a3ce929d0e0e4736-' + '0'.repeat(16) + '-01',
    valid.toUpperCase(), valid.replace(/^00/, 'ff'), valid + '-extra']) {
    assert.equal(parseTraceparent(invalid), null);
  }
});

test('child spans inherit trace ID and use distinct span IDs across await', async () => {
  const saved = []; const tracer = createTraceRecorder({ write: span => saved.push(span) });
  await tracer.runSpan('root', async () => {
    const outer = parseTraceparent(tracer.currentTraceparent());
    await new Promise(resolve => setTimeout(resolve, 1));
    await tracer.runSpan('child', async () => {
      const inner = parseTraceparent(tracer.currentTraceparent());
      assert.equal(inner.traceId, outer.traceId);
      assert.notEqual(inner.spanId, outer.spanId);
    });
  });
  assert.equal(saved.length, 2);
  assert.equal(saved[0].parentSpanId, saved[1].spanId);
});

test('concurrent roots do not share trace context', async () => {
  const t = createTraceRecorder();
  const ids = await Promise.all([1,2,3].map(n => t.runSpan('root', async () => {
    await new Promise(resolve => setTimeout(resolve, n));
    return parseTraceparent(t.currentTraceparent()).traceId;
  })));
  assert.equal(new Set(ids).size, 3);
});

test('an invalid remote parent starts a fresh trace; a valid parent is linked', async () => {
  const records = []; const t = createTraceRecorder({ write: rec => records.push(rec) });
  await t.runSpan('received', async () => {}, { incomingTraceparent: valid });
  await t.runSpan('received', async () => {}, { incomingTraceparent: 'malicious' });
  assert.equal(records[0].parentSpanId, '00f067aa0ba902b7');
  assert.equal(records[0].traceId, parseTraceparent(valid).traceId);
  assert.equal(records[1].parentSpanId, null);
  assert.notEqual(records[1].traceId, records[0].traceId);
});

test('span errors record a failure without recording private exception text', async () => {
  const events = []; const t = createTraceRecorder({ write: record => events.push(record) });
  await assert.rejects(t.runSpan('operation', async () => { throw new Error('private-token'); }), /private-token/);
  assert.equal(events[0].status, 'error');
  assert.ok(events[0].durationMs >= 0);
  assert.ok(!JSON.stringify(events).includes('private-token'));
  assert.equal(t.currentTraceparent(), null);
});

test('the metrics contract keeps series cardinality bounded', () => verifyMetrics(createRequestMetrics));

test('two real HTTP servers link downstream spans and record grouped metrics', async () => {
  const result = await runHttpDemo();
  assert.deepEqual(result.statuses, [200, 200, 404]);
  const api = result.spans.filter(s => s.service === 'api');
  const lookup = result.spans.filter(s => s.service === 'lookup');
  assert.equal(api.length, 3);
  assert.equal(lookup.length, 2);
  for (const child of lookup) {
    assert.ok(api.some(parent => parent.traceId === child.traceId && parent.spanId === child.parentSpanId));
  }
  assert.equal(new Set(api.map(s => s.traceId)).size, 3);
  assert.equal(result.metrics.series.length, 2);
  assert.equal(result.metrics.series.find(s => s.statusClass === '2xx').count, 2);
  assert.equal(result.metrics.series.find(s => s.statusClass === '4xx').count, 1);
});

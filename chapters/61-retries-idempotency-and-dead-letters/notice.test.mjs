import test from 'node:test';
import assert from 'node:assert/strict';
import { createNoticeProcessor, readNotice, PermanentNoticeError } from './notice.mjs';
import { inspectAttempts } from './attempt-model.mjs';

const event = (eventId = 'evt-00000001', status = 'resolved') => ({ name: 'ticket-status-email',
  data: { eventId, ownerId: 7, ticketId: 12, status } });

test('one transient failure followed by success records a proposed delay', async () => {
  let calls = 0;
  const processor = createNoticeProcessor(async () => { if (++calls === 1) throw new Error('retry'); });
  assert.deepEqual(await inspectAttempts(processor, event()),
    { state: 'completed', attemptsMade: 2, plannedDelaysMs: [1000] });
});

test('the destination can deduplicate replay of one event', async () => {
  const effects = new Set();
  const processor = createNoticeProcessor(async (_, { idempotencyKey }) => effects.add(idempotencyKey));
  await inspectAttempts(processor, event());
  await inspectAttempts(processor, event());
  assert.equal(effects.size, 1);
  await inspectAttempts(processor, event('evt-00000002'));
  assert.equal(effects.size, 2);
});

test('same event key is forwarded; no whole ticket is passed', async () => {
  const calls = [];
  await createNoticeProcessor(async (...args) => calls.push(args))(event());
  assert.deepEqual(calls, [[{ ownerId: 7, ticketId: 12, status: 'resolved' }, { idempotencyKey: 'evt-00000001' }]]);
});

test('a poison job is rejected before any external effect and without retry', async () => {
  let calls = 0;
  const bad = { ...event(), data: { ...event().data, accessToken: 'secret' } };
  const result = await inspectAttempts(createNoticeProcessor(async () => { calls++; }), bad);
  assert.deepEqual(result, { state: 'failed', reason: 'permanent', attemptsMade: 1, plannedDelaysMs: [] });
  assert.equal(calls, 0);
});

test('invalid identifiers and event envelope are permanent errors', () => {
  assert.throws(() => readNotice(event('bad')), PermanentNoticeError);
  assert.throws(() => readNotice({ ...event(), data: { ...event().data, ownerId: 0 } }), PermanentNoticeError);
  assert.throws(() => readNotice({ ...event(), name: 'other-job' }), PermanentNoticeError);
});

test('three exhausted attempts do not claim successful delivery', async () => {
  const result = await inspectAttempts(createNoticeProcessor(async () => { throw new Error('offline'); }), event());
  assert.deepEqual(result, { state: 'failed', reason: 'exhausted', attemptsMade: 3, plannedDelaysMs: [1000, 2000] });
});

test('unexpected send failure propagates unchanged from processor', async () => {
  const failure = new Error('gateway offline');
  await assert.rejects(createNoticeProcessor(async () => { throw failure; })(event()), e => e === failure);
});

test('model rejects unbounded attempts or invalid delay', async () => {
  await assert.rejects(inspectAttempts(async () => {}, event(), { attempts: 50 }), RangeError);
  await assert.rejects(inspectAttempts(async () => {}, event(), { baseDelayMs: 0 }), RangeError);
});

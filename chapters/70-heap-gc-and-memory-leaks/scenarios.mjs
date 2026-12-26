import assert from 'node:assert/strict';

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

export const cases = [
  {
    name: 'successful work returns its value and releases the request',
    async run(create) {
      const tracker = create();
      const value = { id: 'ticket-1' };
      assert.equal(await tracker.run('ticket-1', 'note', async () => value), value);
      assert.deepEqual(tracker.activeIds(), []);
    },
  },
  {
    name: 'rejected asynchronous work releases retained text',
    async run(create) {
      const tracker = create();
      const original = new Error('database unavailable');
      await assert.rejects(tracker.run('ticket-2', 'private note', async () => {
        throw original;
      }), error => error === original, 'propagate the original rejection');
      assert.deepEqual(tracker.activeIds(), [], 'failed requests must not stay in the map');
    },
  },
  {
    name: 'a synchronous throw from work also releases the entry',
    async run(create) {
      const tracker = create();
      const original = new Error('invalid state');
      await assert.rejects(tracker.run('ticket-3', 'note', () => {
        throw original;
      }), error => error === original, 'propagate the original exception');
      assert.deepEqual(tracker.activeIds(), []);
    },
  },
  {
    name: 'unsettled requests remain visible until completion',
    async run(create) {
      const tracker = create({ maxInFlight: 2 });
      const gate = deferred();
      const pending = tracker.run('ticket-4', 'note', () => gate.promise);
      try {
        assert.deepEqual(tracker.activeIds(), ['ticket-4']);
        let called = false;
        await assert.rejects(tracker.run('ticket-4', 'other', async () => { called = true; }));
        assert.equal(called, false, 'duplicate work must not run');
      } finally {
        gate.resolve('finished');
        assert.equal(await pending, 'finished');
      }
      assert.deepEqual(tracker.activeIds(), []);
    },
  },
  {
    name: 'capacity cannot grow without bound',
    async run(create) {
      const tracker = create({ maxInFlight: 1 });
      const gate = deferred();
      const pending = tracker.run('ticket-5', 'first', () => gate.promise);
      try {
        let called = false;
        await assert.rejects(tracker.run('ticket-6', 'second', async () => { called = true; }));
        assert.equal(called, false, 'work beyond capacity must not run');
        assert.deepEqual(tracker.activeIds(), ['ticket-5']);
      } finally {
        gate.resolve(5);
        await pending;
      }
      assert.deepEqual(tracker.activeIds(), []);
    },
  },
  {
    name: 'UTF-8 payload budget is checked before retention',
    async run(create) {
      const tracker = create({ maxPayloadBytes: 3 });
      let called = false;
      await assert.rejects(tracker.run('ticket-7', 'éé', async () => { called = true; }));
      assert.equal(called, false, 'oversized work must not run');
      assert.deepEqual(tracker.activeIds(), []);
      assert.equal(await tracker.run('ticket-8', 'éa', async () => 'ok'), 'ok');
    },
  },
  {
    name: 'a failed request frees its ID and slot for reuse',
    async run(create) {
      const tracker = create({ maxInFlight: 1 });
      await assert.rejects(tracker.run('ticket-9', 'first', async () => { throw new Error('rejected'); }));
      assert.equal(await tracker.run('ticket-9', 'next', async () => 'allowed'), 'allowed');
    },
  },
  {
    name: 'malformed requests are refused before work runs',
    async run(create) {
      const tracker = create();
      let calls = 0;
      const work = () => { calls++; };
      for (const id of ['', 'a b', 'café', 'id\n', 'a'.repeat(41), 12]) {
        await assert.rejects(tracker.run(id, 'note', work));
      }
      await assert.rejects(tracker.run('valid-id', {}, work));
      await assert.rejects(tracker.run('valid-id', 'note', null));
      assert.equal(calls, 0);
      assert.deepEqual(tracker.activeIds(), []);
      assert.equal(await tracker.run('a'.repeat(40), 'note', () => 'ok'), 'ok');
    },
  },
  {
    name: 'default limits admit four active requests and at most 8192 UTF-8 bytes',
    async run(create) {
      const tracker = create();
      const gate = deferred();
      const text = 'é'.repeat(4096);
      const pending = [1, 2, 3, 4].map(id => tracker.run(`ticket-${id}`, text, () => gate.promise));
      try {
        assert.equal(tracker.activeIds().length, 4);
        await assert.rejects(tracker.run('ticket-5', 'note', async () => 0));
      } finally {
        gate.resolve();
        await Promise.all(pending);
      }
      await assert.rejects(tracker.run('ticket-5', text + 'a', async () => 0));
      assert.deepEqual(tracker.activeIds(), []);
    },
  },
  {
    name: 'invalid configuration is rejected',
    async run(create) {
      for (const maxInFlight of [0, 1.5, 1001]) assert.throws(() => create({ maxInFlight }));
      for (const maxPayloadBytes of [0, 1.5, 65537]) assert.throws(() => create({ maxPayloadBytes }));
      assert.doesNotThrow(() => create({ maxInFlight: 1, maxPayloadBytes: 1 }));
      assert.doesNotThrow(() => create({ maxInFlight: 1000, maxPayloadBytes: 65536 }));
    },
  },
];

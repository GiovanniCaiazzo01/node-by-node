import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

function fixture(createCorrelation) {
  const lines = [];
  let n = 0;
  const tracer = createCorrelation({
    write(line) {
      assert.equal(typeof line, 'string', 'write receives a JSON string');
      lines.push(JSON.parse(line));
    },
    makeId() { return `req-${++n}`; }
  });
  return { tracer, lines };
}

export const cases = [
  {
    name: 'two interleaved requests keep their own ID after await',
    async run(createCorrelation) {
      const { tracer, lines } = fixture(createCorrelation);
      let release;
      const held = new Promise((resolve) => { release = resolve; });
      const first = tracer.run(async (id) => {
        tracer.log('request.start', { ticketId: 1 });
        await held;
        tracer.log('request.end', { ticketId: 1, statusCode: 200 });
        return id;
      });
      const second = async () => {
        try {
          return await tracer.run(async (id) => {
            await delay(1);
            tracer.log('request.end', { ticketId: 2, statusCode: 200 });
            return id;
          });
        } finally {
          release();
        }
      };
      const [firstId, secondId] = await Promise.all([first, second()]);
      assert.notEqual(firstId, secondId);
      assert.deepEqual(lines.filter(x => x.ticketId === 1).map(x => x.reqId), [firstId, firstId]);
      assert.deepEqual(lines.filter(x => x.ticketId === 2).map(x => x.reqId), [secondId]);
    }
  },
  {
    name: 'request ID is absent outside a request',
    async run(createCorrelation) {
      const { tracer, lines } = fixture(createCorrelation);
      assert.equal(tracer.currentId(), undefined);
      const value = { message: 'result' };
      assert.equal(tracer.run(() => value), value);
      await tracer.run(async (id) => {
        await Promise.resolve();
        assert.equal(tracer.currentId(), id);
      });
      assert.equal(tracer.currentId(), undefined);
      assert.deepEqual(tracer.log('service.ready', { reqId: 'caller-id' }), {
        event: 'service.ready', level: 'info',
      });
      assert.deepEqual(lines, [{ event: 'service.ready', level: 'info' }]);
    }
  },
  {
    name: 'nested request restores the parent context',
    async run(createCorrelation) {
      const { tracer } = fixture(createCorrelation);
      await tracer.run(async (parent) => {
        await tracer.run(async (child) => {
          await delay(1);
          assert.equal(tracer.currentId(), child);
        });
        assert.equal(tracer.currentId(), parent);
      });
      assert.equal(tracer.currentId(), undefined);
    }
  },
  {
    name: 'throwing and rejecting work does not leak context',
    async run(createCorrelation) {
      const { tracer } = fixture(createCorrelation);
      const thrown = new Error('intentional');
      const rejected = new Error('rejected');
      assert.throws(() => tracer.run(() => { throw thrown; }), error => error === thrown);
      await assert.rejects(tracer.run(async () => { await delay(1); throw rejected; }), error => error === rejected);
      assert.equal(tracer.currentId(), undefined);
    }
  },
  {
    name: 'only allow-listed structured fields are logged',
    async run(createCorrelation) {
      const { tracer, lines } = fixture(createCorrelation);
      const returned = await tracer.run(async () =>
        tracer.log('ticket.lookup', {
          ticketId: 3, statusCode: 200,
          authorization: 'Bearer dont-log-me',
          cookie: 'private session',
          reqId: 'caller-id',
          error: new Error('private error'),
          headers: { cookie: 'sensitive header' },
          body: { password: 'sensitive' },
          message: 'unsafe free text'
        }));
      const expected = { event: 'ticket.lookup', level: 'info', reqId: 'req-1', ticketId: 3, statusCode: 200 };
      assert.deepEqual(lines, [expected], 'write one record using only validated fields and the context ID');
      assert.deepEqual(returned, expected, 'return the same data that was written');
    }
  },
  {
    name: 'invalid event and fields produce no log entry',
    async run(createCorrelation) {
      const { tracer, lines } = fixture(createCorrelation);
      for (const event of ['', 'Ticket', '9ticket', 'ticket lookup', 'ticket\n', 'a'.repeat(41)]) {
        assert.throws(() => tracer.log(event));
      }
      for (const ticketId of [-1, 0, '3', 2.5, Number.MAX_SAFE_INTEGER + 1]) {
        assert.throws(() => tracer.log('ticket.lookup', { ticketId }));
      }
      for (const statusCode of [99, 600, 200.5, '200']) {
        assert.throws(() => tracer.log('ticket.lookup', { statusCode }));
      }
      assert.equal(lines.length, 0);
      tracer.log('a._-' + 'x'.repeat(36), { ticketId: Number.MAX_SAFE_INTEGER, statusCode: 100 });
      tracer.log('ticket.lookup', { ticketId: 1, statusCode: 599 });
      assert.equal(lines.length, 2);
    }
  },
  {
    name: 'validates logger options, generated IDs and callbacks',
    async run(createCorrelation) {
      const { tracer } = fixture(createCorrelation);
      assert.throws(() => createCorrelation({ write: null }));
      assert.throws(() => createCorrelation({ write() {}, makeId: 7 }));
      assert.throws(() => tracer.run(null));
      for (const id of ['', 'a'.repeat(81), 'line\nbreak', 7]) {
        const unsafe = createCorrelation({ write() {}, makeId: () => id });
        let called = false;
        assert.throws(() => unsafe.run(() => { called = true; }));
        assert.equal(called, false);
      }
      const longestId = 'a'.repeat(80);
      const longest = createCorrelation({ write() {}, makeId: () => longestId });
      assert.equal(longest.run(id => id), longestId);
      const defaultTracer = createCorrelation({ write() {} });
      assert.match(defaultTracer.run(id => id), /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    }
  }
];

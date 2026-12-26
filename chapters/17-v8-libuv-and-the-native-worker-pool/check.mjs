import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const target = process.argv[2] || './solution.js';
const { compressTicketNotes, compressNote } = await import(pathToFileURL(resolve(target)).href);
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const tick = () => new Promise((done) => setImmediate(done));
function deferred() {
  let resolvePromise;
  let rejectPromise;
  const promise = new Promise((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });
  return { promise, resolve: resolvePromise, reject: rejectPromise };
}

// A real native zlib operation must round-trip; compressed bytes can vary by runtime.
test('real gzip round-trips UTF-8', async () => {
  const notes = ['#1: café', '#2: 🛠️'];
  const zipped = await compressTicketNotes(notes);
  assert.equal(zipped.length, 2);
  zipped.forEach((buffer, i) => {
    assert.ok(Buffer.isBuffer(buffer));
    assert.equal(gunzipSync(buffer).toString('utf8'), notes[i]);
  });
});
test('single native compressor returns a Buffer', async () => {
  const compressed = await compressNote('open');
  assert.ok(Buffer.isBuffer(compressed));
  assert.equal(gunzipSync(compressed).toString('utf8'), 'open');
});
test('empty input is allowed', async () => {
  assert.deepEqual(await compressTicketNotes([]), []);
});
test('non-array and non-string notes are rejected before starting', async () => {
  for (const notes of [null, 'hello', [0], ['ok', null], [''], Array(21).fill('ok')]) {
    let called = 0;
    await assert.rejects(() => compressTicketNotes(notes, {
      compress: async () => { called++; return Buffer.from('x'); },
    }), TypeError);
    assert.equal(called, 0);
  }
});
test('missing array entries are rejected before submitting compression', async () => {
  const notes = ['first', , 'third'];
  let called = 0;
  await assert.rejects(() => compressTicketNotes(notes, {
    compress: async () => { called++; return Buffer.from('x'); },
  }), TypeError);
  assert.equal(called, 0);
});
test('UTF-8 byte limit is enforced before starting work', async () => {
  let calls = 0;
  await assert.rejects(() => compressTicketNotes(['x', '🦊'.repeat(1025)], {
    compress: async () => { calls++; return Buffer.from('x'); },
  }), TypeError);
  assert.equal(calls, 0);
  const result = await compressTicketNotes(['x'.repeat(4096)], {
    compress: async () => Buffer.from('ok'),
  });
  assert.equal(result.length, 1);
});
test('invalid concurrency values are rejected', async () => {
  for (const concurrency of [0, 5, -1, 1.5, NaN, '2']) {
    await assert.rejects(() => compressTicketNotes(['note'], { concurrency }), RangeError);
  }
});
test('invalid compression callback is rejected', async () => {
  await assert.rejects(() => compressTicketNotes(['note'], { compress: null }), TypeError);
});
test('default limit never starts more than two calls together and preserves order', async () => {
  const gates = Object.fromEntries('abcd'.split('').map((s) => [s, deferred()]));
  const calls = [];
  const pending = compressTicketNotes(['a', 'b', 'c', 'd'], {
    compress: async (s) => { calls.push(s); await gates[s].promise; return Buffer.from(s); },
  });
  await tick();
  assert.deepEqual(calls, ['a', 'b']);
  gates.b.resolve(); await tick();
  assert.deepEqual(calls, ['a', 'b', 'c']);
  gates.a.resolve(); await tick();
  assert.deepEqual(calls, ['a', 'b', 'c', 'd']);
  gates.d.resolve(); gates.c.resolve();
  assert.deepEqual((await pending).map((b) => b.toString()), ['a', 'b', 'c', 'd']);
});
test('concurrency of one runs sequentially', async () => {
  const active = { now: 0, max: 0 };
  const output = await compressTicketNotes(['a', 'b', 'c'], {
    concurrency: 1,
    compress: async (s) => {
      active.now++;
      active.max = Math.max(active.max, active.now);
      await tick();
      active.now--;
      return Buffer.from(s);
    },
  });
  assert.equal(active.max, 1);
  assert.deepEqual(output.map((b) => b.toString()), ['a', 'b', 'c']);
});
test('limit of four allows four submissions, not five', async () => {
  const gates = Array.from({ length: 5 }, deferred);
  let count = 0;
  const running = compressTicketNotes(Array(5).fill('x'), {
    concurrency: 4,
    compress: async () => { const gate = gates[count++]; await gate.promise; return Buffer.from('x'); },
  });
  await tick(); assert.equal(count, 4);
  gates[0].resolve(); await tick(); assert.equal(count, 5);
  gates.slice(1).forEach((gate) => gate.resolve());
  assert.equal((await running).length, 5);
});
test('a failed job stops queued submissions but waits for work already started', async () => {
  const gates = [deferred(), deferred()];
  const firstFailure = new Error('failed compression');
  const calls = [];
  let settled = false;
  const running = compressTicketNotes(['a', 'b', 'c', 'd'], {
    compress: async (s) => {
      calls.push(s);
      if (s === 'a') return gates[0].promise;
      if (s === 'b') return gates[1].promise;
      return Buffer.from(s);
    },
  }).finally(() => { settled = true; });
  // Attach the rejection handler before rejecting a gate.
  const result = assert.rejects(running, error => error === firstFailure, 'preserve the first observed error');
  await tick(); assert.deepEqual(calls, ['a', 'b']);
  gates[0].reject(firstFailure);
  await tick();
  assert.equal(settled, false);
  assert.deepEqual(calls, ['a', 'b']);
  gates[1].reject(new Error('another compression failed'));
  await result;
  assert.equal(settled, true);
});
test('even an undefined rejection stops new submissions', async () => {
  let started = 0;
  let rejected = false;
  try {
    await compressTicketNotes(['a', 'b', 'c'], {
      concurrency: 1,
      compress: async () => { started++; throw undefined; },
    });
  } catch (error) {
    rejected = true;
    assert.equal(error, undefined);
  }
  assert.equal(rejected, true);
  assert.equal(started, 1);
});
test('invalid compressor result is rejected', async () => {
  await assert.rejects(() => compressTicketNotes(['a'], {
    compress: async () => 'not bytes',
  }), TypeError);
});
test('synchronous compressor errors reject', async () => {
  const failure = new Error('zlib unavailable');
  await assert.rejects(() => compressTicketNotes(['a'], {
    compress: () => { throw failure; },
  }), error => error === failure, 'preserve the error thrown by the compressor');
});

let passed = 0;
for (const { name, fn } of tests) {
  try {
    await fn();
    passed++;
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}: ${error.stack || error}`);
  }
}
console.log(`${passed}/${tests.length} passed`);
if (passed !== tests.length) process.exitCode = 1;

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { setImmediate as tick } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';

const here = dirname(fileURLToPath(import.meta.url));
const filename = resolve(process.argv[2] ?? resolve(here, 'solution.js'));
const { exportTicketSummaries } = await import(pathToFileURL(filename).href);

function input(...chunks) {
  return Readable.from(chunks, { objectMode: false, highWaterMark: 1 });
}

function output() {
  const bytes = [];
  const writable = new Writable({ highWaterMark: 1, decodeStrings: false, write(chunk, _encoding, done) {
    if (!Buffer.isBuffer(chunk)) {
      done(new TypeError('each summary must be a Buffer'));
      return;
    }
    bytes.push(chunk);
    done();
  } });
  return { writable, bytes, text: () => Buffer.concat(bytes).toString('utf8') };
}

async function run(...chunks) {
  const sink = output();
  await exportTicketSummaries(input(...chunks), sink.writable);
  return sink.text();
}

const line = (id, status = 'open', title = 'Ticket') =>
  Buffer.from(JSON.stringify({ id, status, title }) + '\n', 'utf8');

// Tests deliberately split lines at unexpected positions, not only at \n.
test('one record becomes one formatted line', async () => {
  assert.equal(await run(line(42, 'resolved')), '#42: resolved\n');
});

test('multiple records remain in input order across arbitrary chunks', async () => {
  const all = Buffer.concat([line(42), line(7, 'in_progress'), line(9, 'resolved')]);
  const parts = [...all].map((byte) => Buffer.from([byte]));
  const sink = output();
  await exportTicketSummaries(input(...parts), sink.writable);
  assert.deepEqual(sink.bytes, ['#42: open\n', '#7: in_progress\n', '#9: resolved\n'].map(text => Buffer.from(text)));
});

test('splitting inside UTF-8 does not split a ticket', async () => {
  const all = line(12, 'open', '🔧');
  const emoji = all.indexOf(Buffer.from('🔧'));
  assert.ok(emoji >= 0);
  assert.equal(await run(all.subarray(0, emoji + 1), all.subarray(emoji + 1)), '#12: open\n');
});

test('final line without newline is processed; empty source is valid', async () => {
  assert.equal(await run(Buffer.from('{"id":3,"status":"open"}')), '#3: open\n');
  assert.equal(await run(), '');
});

test('exactly 256 input bytes accepted; 257 rejected even across chunks', async () => {
  const prefix = '{"id":2,"status":"open","title":"';
  const suffix = '"}';
  const within = Buffer.from(prefix + 'a'.repeat(256 - Buffer.byteLength(prefix + suffix)) + suffix);
  assert.equal(within.length, 256);
  assert.equal(await run(within), '#2: open\n');
  const beyond = Buffer.concat([within.subarray(0, 5), Buffer.from('a'.repeat(2)), within.subarray(5)]);
  await assert.rejects(run(beyond.subarray(0, 100), beyond.subarray(100)), RangeError);
});

test('invalid JSON and empty lines fail instead of skipping silently', async () => {
  await assert.rejects(run(Buffer.from('{broken}\n')), SyntaxError);
  await assert.rejects(run(Buffer.from('\n')), SyntaxError);
  await assert.rejects(run(Buffer.from('{}\n\n')), TypeError);
});

test('invalid UTF-8 is rejected, not converted to replacement characters', async () => {
  await assert.rejects(run(Buffer.from([0x7b, 0x22, 0x78, 0x22, 0x3a, 0x22, 0xc3, 0x22, 0x7d, 0x0a])), TypeError);
});

test('unrecognized ticket fields are rejected', async () => {
  for (const record of [null, [], {id:0,status:'open'}, {id:2,status:'waiting'}, {id:'2',status:'open'}]) {
    await assert.rejects(run(Buffer.from(JSON.stringify(record) + '\n')), TypeError);
  }
});

test('a byte stream is required and argument types are validated', async () => {
  const sink = output();
  await assert.rejects(exportTicketSummaries({}, sink.writable), TypeError);
  await assert.rejects(exportTicketSummaries(input(line(1)), {}), TypeError);
  await assert.rejects(exportTicketSummaries(Readable.from(['{"id":1,"status":"open"}\n']), output().writable), TypeError);
});

test('source errors reach the caller; pipeline destroys the writable', async () => {
  const source = new Readable({ read() { this.destroy(new Error('read failed')); } });
  const sink = output();
  await assert.rejects(exportTicketSummaries(source, sink.writable), /read failed/);
  assert.equal(sink.writable.destroyed, true);
});

test('destination errors reach the caller; pipeline destroys the source', async () => {
  const source = input(line(1));
  const sink = new Writable({ write(_chunk, _enc, done) { done(new Error('disk full')); } });
  await assert.rejects(exportTicketSummaries(source, sink), /disk full/);
  assert.equal(source.destroyed, true);
});

test('abort while a destination write is pending rejects and closes streams', async () => {
  const controller = new AbortController();
  let firstWrite;
  const started = new Promise((resolveStarted) => { firstWrite = resolveStarted; });
  const source = input(line(1), line(2));
  const sink = new Writable({ write(_chunk, _enc, _done) { firstWrite(); /* Deliberately held */ } });
  const pending = exportTicketSummaries(source, sink, { signal: controller.signal });
  await started;
  controller.abort();
  await assert.rejects(pending, (err) => err.name === 'AbortError');
  assert.equal(source.destroyed, true);
  assert.equal(sink.destroyed, true);
});

test('backpressure stops the producer from consuming all records at once', async () => {
  let supplied = 0;
  async function* tickets() {
    for (let id = 1; id <= 600; id++) {
      supplied++;
      yield line(id);
    }
  }
  let notifyStart;
  const firstWrite = new Promise((resolveStart) => { notifyStart = resolveStart; });
  let unblock;
  const dest = new Writable({ highWaterMark: 1, write(_chunk, _enc, done) {
    if (!unblock) { unblock = done; notifyStart(); }
    else done();
  } });
  const pending = exportTicketSummaries(Readable.from(tickets(), { highWaterMark: 1 }), dest);
  await firstWrite;
  await tick();
  const observed = supplied;
  unblock();
  await pending;
  assert.ok(observed < 600, `producer consumed ${observed} records while destination blocked`);
  assert.equal(supplied, 600);
});

test('the example prints summaries and exits', () => {
  const stdout = execFileSync(process.execPath, [resolve(here, 'example.js')], { encoding: 'utf8' });
  assert.equal(stdout.trim(), '#42: open\n#17: in_progress\n#9: resolved');
});

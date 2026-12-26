# Lab — Bound native compression submissions

A support desk needs to compress a small batch of text notes. `node:zlib.gzip` runs native work asynchronously, but calling it for every note immediately can overwhelm a shared worker pool. Write `compressTicketNotes()` in your own copy of [starter.js](./starter.js).

**Contract:** export `compressNote(note)`, a Promise-returning wrapper around Node's callback-based `gzip`, and `compressTicketNotes(notes, { concurrency = 2, compress = compressNote } = {})`.

1. Validate **before launching any work**: `notes` must be an array of at most 20 nonempty strings, each at most 4096 UTF-8 bytes. An empty array is valid. Reject bad notes with `TypeError`.
2. The concurrency limit must be an integer from 1 through 4. Reject invalid limits with `RangeError`. The optional `compress` must be a function; reject otherwise with `TypeError`.
3. Submit no more than `concurrency` unfinished calls to `compress` at a time. Return an array of Buffers in **input order**, even if jobs finish out of order.
4. Every `compress` result must be a Buffer. On the first observed error or invalid result, stop starting new work, wait until submitted calls settle, then reject with that error. Synchronous throws from `compress` count as errors.
5. Do not use `gzipSync`, `Promise.all(notes.map(...))` or a new `Worker` per note. A bounded number of async lanes is sufficient.

**Run:**

```sh
cd chapters/17-v8-libuv-and-the-native-worker-pool
test -e lab-answer.js || cp starter.js lab-answer.js
# Write the solution in lab-answer.js.
node check.mjs ./lab-answer.js
```

The checker verifies round-trip compression, validation before work, bounded submissions, output order and failure cleanup using deterministic gates. When two submitted jobs fail, it checks that the batch waits for both and rejects with the original error from the first observed failure. Try solving before reading [solution.md](./solution.md).

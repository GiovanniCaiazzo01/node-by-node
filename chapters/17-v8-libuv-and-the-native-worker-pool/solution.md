# Explained solution — small lanes, shared native pool

The [reference implementation](./solution.js) uses `promisify(gzip)` to turn Node's error-first callback into a Promise. This wrapper does not create a JavaScript Worker thread; the underlying `zlib` operation is already asynchronous.

Input validation happens **before** starting any lane. `Array.from(notes)` makes missing array entries visible as `undefined`; using `notes.some(...)` directly would skip those entries and could send `undefined` to `compress`. `Buffer.byteLength(note, 'utf8')` is important: 4096 characters can occupy more than 4096 bytes in UTF-8. The batch and per-note limits keep this small exercise bounded, though total memory also includes compressed results and library buffers.

The function makes at most `Math.min(concurrency, notes.length)` asynchronous **lanes**. Each lane takes the next index, awaits one compression and stores the result at that index. The shared index needs no lock: JavaScript reads and increments it synchronously before the `await`, so no other lane can run in between. Later completions may be out of order, so writing by index preserves the input order.

If compression fails, a shared `failure` variable is set. Other lanes finish the work they already submitted but do not start more. `Promise.all()` then waits for those lanes, which *catch* errors rather than rejecting independently. Finally the function rejects with the first observed failure. This is **cooperative stopping of new submissions**, not cancellation of native work already running.

The tests inject a `compress` function so they can hold and release individual Promises. A separate test runs the real `gzip` and decompresses the result. It does not compare compressed bytes, because those can change with the zlib version.

**Tradeoff:** a bounded array result still stores all returned Buffers. For a large export, [streams and backpressure](../15-streams-and-backpressure/README.md) are more appropriate than loading an entire batch into memory. More concurrent calls may also contend for CPU or pool threads. Use measurements before changing a concurrency limit or `UV_THREADPOOL_SIZE`.

```sh
node check.mjs ./solution.js
npm test
```

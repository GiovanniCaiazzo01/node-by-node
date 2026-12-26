# 17. V8, libuv and the native worker pool

A support-desk service needs to compress an export while it continues to handle requests. If we call a synchronous compression function, JavaScript must wait for it to finish. If we use an asynchronous compression API, where does the work actually happen? **Not every asynchronous operation runs on a separate thread.**

This lesson connects the [event loop](../08-the-event-loop-and-timers/README.md), [bounded concurrency](../10-cancellation-and-bounded-concurrency/README.md) and [streams](../15-streams-and-backpressure/README.md) to the components underneath Node.js.

## 17.1 Three different jobs

**V8** is the JavaScript engine. In an ordinary Node.js main thread, it executes your JavaScript, including parsing objects and calling your handlers. Long synchronous JavaScript work occupies that thread; wrapping a calculation in `Promise.resolve()` does not move it elsewhere.

**libuv** is a native library Node.js uses for event-loop integration and several kinds of asynchronous work. It can ask the **operating system** to report when a network socket is ready without dedicating one thread to wait on every connection. Some operations cannot be handled through that kind of readiness notification. For those, Node.js submits work to libuv's **native worker pool**.

The built-in worker pool contains native threads that can perform selected operations while the JavaScript event loop remains available to run other callbacks. When a pool task completes, Node.js arranges for the result callback to run on the JavaScript event loop. Your callback itself never runs in the pool.

```mermaid
flowchart TD
    A["Your JavaScript (V8, main thread)"] --> B{"Which API?"}
    B -->|"network socket"| C["Operating system reports readiness"]
    B -->|"fs, zlib, dns.lookup, some crypto"| D["libuv worker pool thread"]
    C --> E["Event loop"]
    D --> E
    E --> F["Your callback (V8, main thread)"]
```

| Example operation | Where the significant work happens |
| --- | --- |
| `JSON.stringify(largeObject)` | V8, on the calling JavaScript thread |
| `setImmediate(callback)` | Callback runs on the event loop; no pool task |
| Network socket readiness | OS/event-loop integration; not normally one pool worker per socket |
| `fs.readFile(...)` | Native filesystem work through the libuv pool (with platform-specific OS calls) |
| `zlib.gzip(..., callback)` | Native compression through the libuv pool |
| `dns.lookup(...)` | OS name lookup performed through the libuv pool |
| `dns.resolve(...)` | Asynchronous DNS queries, without the libuv pool |

## 17.2 Follow one compression request

For our ticket export, `node:zlib` provides two ways to compress the same data. `gzipSync(data)` does the compression before returning. During that call, the calling JavaScript thread cannot process another JavaScript callback. `gzip(data, callback)` submits native compression work and eventually calls your callback with an error or compressed bytes.

```js
import { gzip, gzipSync } from 'node:zlib';

const input = Buffer.from('ticket-42');
const compressedNow = gzipSync(input); // Synchronous: JavaScript waits.
gzip(input, (error, compressedLater) => {
  if (error) return console.error(error);
  console.log(compressedLater.length);
});
```

The asynchronous version does **not** make compression free. The native work still consumes CPU and memory. Its callback still runs in JavaScript. It only keeps the main thread free while the native compression runs. Do not rely on the order either: a small compression may finish before or after a timer or an immediate callback.

Our runnable [example](./example.js) wraps the callback-based API in a Promise, compresses one ticket note and decompresses it to verify the bytes. It also schedules an immediate callback. The last output line only confirms that the callback ran, not when.

```sh
cd chapters/17-v8-libuv-and-the-native-worker-pool
npm start
```

Expected output:

```text
Note restored: Customer saw a timeout.
Compressed result is a Buffer: true
An event-loop callback ran: true
```

## 17.3 The native pool is shared, not unlimited

The libuv pool defaults to **four threads**. Its size can be set using the startup environment variable `UV_THREADPOOL_SIZE`. The pool is shared by operations including file I/O, some cryptography APIs, `zlib`, and `dns.lookup()`. Many pending compression tasks can therefore delay an unrelated file read. Increasing the thread count is not automatically an improvement: threads consume resources, and CPU cores and downstream work still have limits.

You can watch this happen. [saturate.js](./saturate.js) starts eight slow password hashes, then asks for the metadata of one small file:

```sh
node saturate.js
```

One run on an 8-core laptop that was busy with other work printed:

```text
timer ran at 23 ms
hash 3 finished at 1633 ms
hash 4 finished at 1803 ms
hash 2 finished at 1893 ms
hash 1 finished at 2134 ms
hash 5 finished at 3345 ms
file stat finished at 3345 ms
hash 7 finished at 3575 ms
hash 6 finished at 3953 ms
hash 8 finished at 4115 ms
```

Your times will differ, but look for the same shape. The hashes finish in two waves of four. The timer runs on time, because the event loop is free. The file read should take well under a millisecond, yet it waits more than three seconds for a pool thread. An event-loop delay graph would look healthy while every file read in the process was stuck.

Now give the pool eight threads. The variable must be set before Node.js starts:

```sh
UV_THREADPOOL_SIZE=8 node saturate.js
```

The hashes finish in one wave, but each takes longer if they compete for CPU cores. The file read still waits behind all eight, because it was submitted last. A bigger pool moves the limit; it does not remove it.

The limit in our lab is a different number. It controls **how many operations our application submits at once**, not how many pool threads exist.

The `node:worker_threads` API is a *different* tool. It creates additional threads that run your own JavaScript. [Chapter 18](../18-worker-threads-and-cpu-bound-work/README.md) covers it.

## 17.4 Failure and fairness

If the compressor rejects, the application should stop submitting new ticket notes and report the failure. Work already submitted keeps running, so we wait for it to settle before rejecting. Otherwise the caller would believe the batch is over while jobs are still using the pool. Even with an application-level limit, buffers for inputs and results still occupy memory. The lab caps each note at **4096 UTF-8 bytes** and each batch at **20 notes**.

Work through the [lab](./lab.md) using [starter.js](./starter.js), then compare with the [explained solution](./solution.md). The tests replace the compressor with Promises they can hold and release, so they check submissions and ordering without depending on timing.

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
# Complete lab-answer.js, then:
node check.mjs ./lab-answer.js
npm test
node check.mjs ./solution.js
```

**Recap:** asynchronous does not mean threaded. Network I/O waits on the operating system; file I/O, `zlib`, `dns.lookup()` and some crypto share four pool threads by default. Because the pool is shared, a flood of one kind of work delays the others. Limit how much you submit.

[Previous chapter](../16-cryptography-for-applications/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../18-worker-threads-and-cpu-bound-work/README.md)

## Further reading

- [Don't block the event loop or the worker pool](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop): which APIs use the pool and how to keep both responsive
- [DNS implementation considerations](https://nodejs.org/api/dns.html#implementation-considerations): why `lookup()` and `resolve()` behave differently
- [libuv thread pool](https://docs.libuv.org/en/v1.x/threadpool.html): default size and what shares it

[Verification record](../../docs/verification/17-v8-libuv-and-the-native-worker-pool.md)

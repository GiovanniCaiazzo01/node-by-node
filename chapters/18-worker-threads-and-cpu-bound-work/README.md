# 18. Worker threads and CPU-bound work

Suppose a support-desk server needs to calculate a large report. If the calculation runs inside an HTTP handler, other requests can wait while JavaScript finishes the work. **Can we move the calculation to another JavaScript thread without mistaking it for asynchronous file I/O?**

[Chapter 17](../17-v8-libuv-and-the-native-worker-pool/README.md) introduced the libuv worker pool for selected native operations. This chapter uses `node:worker_threads` instead. A **Worker** runs JavaScript on another thread, with its own event loop. It communicates with the parent using messages. This can help CPU-heavy JavaScript, but not necessarily I/O tasks.

## 18.1 Start with one CPU-heavy task

The standalone function in [prime.js](./prime.js) counts primes up to a given integer. It performs repeated arithmetic, not network or filesystem I/O. It stands in for the report generator and is easier to study.

```js
import { countPrimes } from './prime.js';
console.log(countPrimes(25)); // 9
```

The function runs on whichever JavaScript thread calls it. Calling `await Promise.resolve(countPrimes(25))` does not make the calculation parallel: `countPrimes()` finishes before `Promise.resolve()` receives its argument. A long synchronous calculation on the main thread prevents that thread from processing other JavaScript callbacks until it finishes.

## 18.2 A Worker receives one message

Read [prime-worker.js](./prime-worker.js). The Worker listens for `{ index, limit }` and replies with `{ index, count }`. `postMessage()` sends a structured-clone copy of this small object. For large binary data you can transfer or share memory instead of copying it; this small object does not need that.

[runner.js](./runner.js) starts **one** Worker, sends a job and waits for a reply. It also handles three failure cases: an invalid reply, an `error` event and an `exit` event before a reply. A `finally` block calls and awaits `worker.terminate()`. Termination is asynchronous, and it does not undo anything the Worker already did to the outside world.

Keep the Worker's `error` listener until that termination finishes. Removing it as soon as a reply arrives could leave a late `error` event unhandled and crash the parent process. The handler ignores events after the job has settled, and cleanup removes the listeners once shutdown settles.

```sh
cd chapters/18-worker-threads-and-cpu-bound-work
npm start
```

Expected output:

```text
Same result: true
Primes up to 50,000: 5133
```

The example checks that the main thread and Worker calculate the same answer. Starting a Worker adds startup and message costs. For a tiny job, those costs may outweigh the computation. Node.js recommends reusing a pool for repeated CPU-heavy tasks rather than creating a fresh Worker for each job.

## 18.3 Practice with lifecycle failures

In the [lab](./lab.md), implement a single-Worker request/reply function. You must validate inputs **before** starting a Worker, recognize a mismatched reply and clean up after success or failure. The [explained solution](./solution.md) walks through the [reference implementation](./runner.js).

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
node check.mjs ./lab-answer.js
npm test
```

The checker uses fake Workers to trigger errors and early exits on demand. This first lab covers **a single Worker**. The next section adds a pool.

## 18.4 Reuse a small number of Workers

A new Worker for every ticket report can be wasteful. A more useful arrangement is a **bounded pool**: create a fixed number of Workers, give each one a job, and give it another job only after the previous reply. The pool can process several independent CPU calculations without creating one thread per item. These threads are separate from the libuv pool in Chapter 17.

Try the extended [pool example](./pool-example.js):

```sh
node pool-example.js
```

Expected output:

```text
All results in input order: true
Results: 5133, 6935, 5133, 7837, 6935
```

It submits five prime-counting jobs to two Workers. Each message has an **index**, so results can go back into their original positions even if the calculations finish in a different order. The pool validates a 64-job input cap and a 1–4 Worker limit before starting work.

Read [pool.js](./pool.js) next. A slot has one Worker and, at most, one unfinished request. After a reply, the slot receives another request. On an unexpected reply, Worker error, early exit or posting failure, the batch stops scheduling and closes its Workers. It waits for each `terminate()` Promise and keeps its listeners attached until then.

### Cancellation is a request, not an undo button

A caller may pass an `AbortSignal`. If it is already aborted, no Worker starts. If it aborts during the batch, the parent stops adding new jobs and asks each running Worker to terminate. This stops the calculation itself, which merely ignoring a Promise would not. Work that already finished stays finished.

The [pool lab](./pool-lab.md) asks you to implement this yourself from [pool-starter.js](./pool-starter.js). Compare with the [explained solution](./pool-solution.md) afterward.

```sh
test -e pool-answer.js || cp pool-starter.js pool-answer.js
node pool-check.mjs ./pool-answer.js
node pool-check.mjs ./pool.js
```

## 18.5 Measure the costs before deciding

Run:

```sh
npm run bench
```

[benchmark.mjs](./benchmark.mjs) checks that three approaches produce the same eight prime counts, then records three elapsed-time samples per approach using [`performance.now()`](https://nodejs.org/api/perf_hooks.html#performancenow):

- Main thread, eight jobs sequentially (no Worker startup).
- New Worker per job, sequentially (repeated startup and termination).
- Two Workers reused for the batch (startup and termination once per batch).

One run on Linux x86_64 with Node.js 22.16.0, eight jobs with a limit of 120,000 each, gave these medians:

| Approach | Median |
| --- | --- |
| Main thread | 52.0 ms |
| Fresh Worker per job | 320.4 ms |
| Two reused Workers | 61.8 ms |

Your numbers will differ, but the shape is instructive. Each job takes only about 6 ms, so starting a Worker costs far more than the job itself. Even the two-Worker batch loses to the plain loop, because its startup cost outweighs the parallel work it gains. Raise the limit in `benchmark.mjs` to 1,000,000 and run it again to see where that changes.

So why use Workers at all? Total time is not the only cost. In a server, the main-thread version blocks every other request for the whole calculation; the Worker versions leave the event loop free. And because this pool lives for only one batch, it pays the startup cost every time. A server would create its Workers once and keep them.

**Recap:** a Promise does not move CPU work off the main thread; a Worker does. Reuse Workers, because starting one costs tens of milliseconds. Give each message an identity, and handle `error`, early `exit` and shutdown as carefully as the reply.

[Previous chapter](../17-v8-libuv-and-the-native-worker-pool/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../19-child-processes-and-ipc/README.md)

## Further reading

- [Worker threads](https://nodejs.org/api/worker_threads.html): messages, transfer lists, resource limits and `terminate()`
- [`AsyncResource` worker pool example](https://nodejs.org/api/async_context.html#using-asyncresource-for-a-worker-thread-pool): a long-lived pool from the official docs
- [Don't block the event loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop): partitioning versus offloading CPU work

[Verification record](../../docs/verification/18-worker-threads-and-cpu-bound-work.md)

# 80. A bounded CPU worker service

A Support Desk report needs a large amount of JavaScript calculation. If an HTTP handler performs that calculation directly, it occupies the handler's event-loop thread while other requests wait. Moving the same calculation into a `Promise` does not move it to another thread. **How can we keep the HTTP server responsive without accepting unlimited CPU work?**

[Chapter 18](../18-worker-threads-and-cpu-bound-work/README.md) introduced one Worker and a reusable batch pool. [Chapter 76](../76-scaling-decisions-threads-processes-or-replicas/README.md) compared threads and processes. Now we keep a small set of Workers alive **while an HTTP service receives requests**. The report here counts prime numbers, a simple stand-in for real CPU work.

## 80.1 Two limits, not just two Workers

A **Worker thread** runs JavaScript alongside the main Node.js thread. Here, one Worker takes one calculation at a time. With a pool of two Workers, at most two calculations run concurrently. A **waiting queue** holds work that cannot start yet.

A fixed Worker count alone is insufficient. If the service accepts every incoming request and stores it in an unbounded array, memory use and request latency can grow as fast as clients submit work. This example uses:

- **2 active slots:** work currently assigned to Workers.
- **2 waiting slots:** admitted requests not yet assigned to a Worker.

When all four slots are taken, the next request receives HTTP **503** with `Retry-After: 1`. That header suggests when to retry; it cannot promise capacity in one second. The limits are small so that you can reach them easily. Choose real ones from your workload and CPU budget.

## 80.2 Trace one request

Read [pool.mjs](./pool.mjs), [worker.mjs](./worker.mjs) and [server.mjs](./server.mjs).

1. `GET /reports?limit=100` validates a safe integer between 2 and 300,000.
2. `CpuPool.submit()` finds an idle Worker or queues the job if there is room.
3. The parent sends `{ id, limit }` using `postMessage()`. The Worker counts primes and replies with `{ id, count }`.
4. The parent checks the reply ID and result shape, then frees the slot. A waiting task, if any, gets that slot next.
5. The handler sends JSON such as `{ "limit": 100, "count": 25 }`.

Each Worker is created once for the lifetime of this small service. It does **not** start a new thread for each HTTP request. The request ID associates each reply with its task. The Worker calculates only a bounded input and receives no user secrets or database connections.

A full queue is not a Worker failure. It produces a specific **503 `overloaded`** response. For a Worker failure, including a `messageerror` from an unreadable reply, the pool rejects active and queued tasks and refuses new work. This pool does not restart failed Workers, so the process must be replaced after such a failure. [Chapter 83](../83-rolling-deploys-shutdown-and-health/README.md) covers replacement.

## 80.3 Run the service on loopback

Use Node.js 22 or newer. No npm install, PostgreSQL or Docker is needed. From the repository root:

```sh
cd chapters/80-a-bounded-cpu-worker-service
node --version
node example.mjs
node --test pool.test.mjs request-target.test.mjs
```

`example.mjs` starts two Workers and an HTTP server on `127.0.0.1`. It sends six report requests at once and asks for `/health` while they are in progress. It then tries an invalid report input.

Typically four reports complete and two are rejected. Fast jobs or different scheduling can change that split, but there are never more than two active and two waiting jobs. The `/health` line shows how many reports were still unfinished when the main event loop answered.

The pool records its **peak active count**, rejected submissions, and two observed time totals. Queue wait is the time from admission until a Worker slot is assigned. Worker-slot time runs from assignment until a reply, and **includes message handling and Worker startup delay**, not just pure CPU execution. The example prints averages for completed jobs.

Use [Chapter 67](../67-performance-experiments-and-baselines/README.md) for repeatable load-test design. Running Workers uses CPU cores and memory; under a tight CPU quota, more Workers may simply compete for the same resource. For I/O-bound database requests, await bounded asynchronous I/O instead of sending it to this CPU pool.

## 80.4 Fail explicitly rather than hiding work

The [tests](./pool.test.mjs) use real Worker threads and HTTP requests for normal behavior. For boundary cases they substitute a controlled Worker that finishes only when told to. That makes a full queue, a wrong reply ID or a crash reproducible on any machine.

A malformed HTTP request target is another failure case. The `request.url` string comes from the request line, and `new URL()` can throw a `TypeError` when it cannot parse that string. The server catches this error **before** it admits any CPU work and answers **400 `invalid_request_target`**. Without the catch, a rejected asynchronous HTTP handler could terminate the Node process instead of sending a response. The [request-target test](./request-target.test.mjs) sends a malformed target over a raw TCP connection, then checks that the same process still answers `/health` and a valid report.

On pool shutdown, unfinished tasks are rejected and the Workers are terminated. That is acceptable for a pure calculation. A task that writes to PostgreSQL or calls a third party would need to finish or be safe to repeat.

Two gaps remain in this pool. A calculation keeps running after its client disconnects, and no deadline stops a job that takes too long.

## 80.5 Your lab

A pool can have free Workers and a queue with unused space at the same time. Which should receive a new task first?

Complete the independent [lab](./lab.md) by correcting the admission rule in [starter.mjs](./starter.mjs). Compare it with the [explained solution](./solution.md) afterwards.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs    # expected PASS, exit 0
node check.mjs ./starter.mjs     # expected FAIL, exit 1
```

A checker imports and executes its input file, so only pass a file you trust. Do not fix the starter by simply increasing a queue limit. The point is to **start immediately when a Worker is idle**, enqueue only when all Workers are busy, and reject once both capacities are exhausted.

## Recap

A small reusable Worker pool moves CPU-heavy JavaScript off the HTTP event-loop thread. Bounded admission turns overload into a quick, visible rejection instead of a growing queue. Measure queue waits, running work, failed requests and the actual CPU budget before deciding to enlarge the pool.

[Previous chapter](../79-stateless-request-handling/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../81-scaling-queue-consumers/README.md)

## Further reading

- [Node.js Worker threads](https://nodejs.org/api/worker_threads.html): message, error and exit events, and advice on pooling.
- [Don't block the event loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop): when offloading CPU work pays off.
- [Node.js URL](https://nodejs.org/api/url.html): why `new URL()` throws on invalid input.

[Verification record](../../docs/verification/80-a-bounded-cpu-worker-service.md)

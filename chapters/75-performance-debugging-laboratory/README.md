# 75. Performance debugging laboratory

A Support Desk ticket view is slow. The event loop is not doing much JavaScript work, and raising the number of database connections feels tempting. **What if the request is simply waiting for two independent reads one after the other?** This lab follows the evidence, changes one thing, and measures the result.

The example runs with Node.js 22 or newer and no npm install. It uses two HTTP servers on `127.0.0.1`: an API and a dependency that waits on a timer. You will reuse [Chapter 67's bounded load runner and report](../67-performance-experiments-and-baselines/README.md), the [event-loop diagnosis from Chapter 68](../68-nodejs-event-loop-metrics/README.md) and [Chapter 74's warning about downstream saturation](../74-dependency-and-pool-bottlenecks/README.md).

## 75.1 Write down the symptom before choosing a fix

For each ticket view, the API needs two pieces of information: the ticket title and a comment count. Both reads depend only on ticket ID. Neither result is needed to start the other.

The original handler in [`baseline.mjs`](./baseline.mjs) does this:

```js
const ticket = await loadTicket(ticketId);
const activity = await loadActivity(ticketId);
```

An `await` pauses *this async function* until its promise settles. It does not block the Node.js event loop. But the second dependency call has **not yet started**. If each read waits about 30 ms, the request can spend roughly 60 ms waiting for the two responses, even while JavaScript is free to handle other requests. The exact result varies with scheduling and HTTP overhead.

A trace would show two non-overlapping downstream operations. A CPU profile would not necessarily show expensive JavaScript. In a real service, inspect span timings or add carefully scoped timing around each dependency call before concluding that sequential waiting is the cause.

## 75.2 Change one thing, preserve the response

The reference change in [`solution.mjs`](./solution.mjs) **starts both operations before waiting**:

```js
const [ticket, activity] = await Promise.all([
  loadTicket(ticketId),
  loadActivity(ticketId),
]);
```

```mermaid
sequenceDiagram
  participant API
  participant D as Dependency
  Note over API,D: Before, about 60 ms
  API->>D: ticket
  D-->>API: title
  API->>D: activity
  D-->>API: comment count
  Note over API,D: After, about 30 ms
  API->>D: ticket
  API->>D: activity
  D-->>API: title
  D-->>API: comment count
```

`Promise.all` waits for both results or rejects if either call rejects. It does **not** make one dependency call intrinsically faster or run JavaScript on two CPU cores. It allows these two independent network waits to overlap. It also does **not** cancel the other call when one fails. Each HTTP request in the demonstration has its own timeout; real services need a deliberate request-wide cancellation, connection-budget and error policy.

Do **not** use this pattern when the second read requires data from the first, or when both operations must be serialized for consistency. Parallel SQL calls can compete for a limited connection pool. Starting more work is not the same as increasing safe throughput.

## 75.3 Make a reproducible local experiment

Run from this directory:

```sh
node --version
node --test debug.test.mjs
node --test contract.test.mjs
node example.mjs
```

[`service.mjs`](./service.mjs) creates a loopback downstream that delays each request by a chosen 30 ms, then creates a ticket-view API. `?mode=before` uses the original implementation; `?mode=after` uses the corrected one. First the script confirms **identical JSON**, then checks that a failed activity read produces HTTP 502 in both modes. Only after those correctness checks does it measure.

**Equal responses need not be correct responses.** If both versions returned the same wrong ticket with HTTP 200, comparing them would not catch the defect. The fixed [ticket contract](./contract.mjs) requires exactly the expected three-field view with JSON content type. Both preflight responses must match it; the 502 preflight also verifies the exact error body. Every warm-up and measured request uses the same validator, so incorrect HTTP 200 data becomes a failed attempt instead of a fast success. Invalid warm-ups stop the experiment. Decoding and validation add client-side time to both versions. See the real HTTP [contract tests](./contract.test.mjs).

For each of three rounds, it warms up **8 requests per mode**, then measures **24 requests per mode** with **4 closed-loop clients**, using the same fixed ticket view and a 1,000-ms per-attempt deadline. The order alternates: before/after, after/before, before/after. It reuses Chapter 67's success-only nearest-rank p95 and reports errors and completed-attempt throughput alongside it. All six measured windows have their own wall time; the warm-up is excluded.

Output has this shape (numbers are observed, not prescribed):

```text
Same JSON for before/after: {"id":101,"title":"Cannot log in","commentCount":3}
Simulated activity failure: both modes returned HTTP 502.
Round 1 before: attempts=24, failures=<observed>, p95=<observed>ms, throughput=<observed>/s, downstreamCalls=48, peakDownstream=<observed>
Round 1 after: attempts=24, failures=<observed>, p95=<observed>ms, throughput=<observed>/s, downstreamCalls=48, peakDownstream=<observed>
... four more measured windows ...
```

Each successful view makes two downstream calls, so 24 successful measured views should produce 48 downstream calls. The `peakDownstream` value counts overlapping *timer-backed dependency requests*, not database connections or CPU threads. It can be larger after the change: more overlap uses more downstream capacity.

If the candidate improves latency but causes more timeouts, the improvement is not proven. Compare **each pair**, errors, offered load, p95, throughput and peak downstream concurrency. The load is *closed-loop*, as in Chapter 67, and the client and both servers share one process. Rerun in a quieter environment before making a real decision.

## 75.4 Decide what the evidence supports

The experiment shows whether removing one sequential wait helped under one fixed local workload. Before applying the idea to Fastify/PostgreSQL, record actual query and pool checkout timings, check whether reads are genuinely independent, and repeat the comparison with the same data, concurrency and failure budget.

Use Chapter 68's event-loop delay/utilization if you suspect JavaScript blocking. Use [Chapter 69's CPU profiler](../69-cpu-profiling-and-flame-graphs/README.md) when the CPU appears busy. Use Chapter 74's queue/service distinction when a downstream pool is full. Choose the tool that can tell your competing explanations apart.

## 75.5 Independent lab

Open [lab.md](./lab.md) and edit a copy of [`starter.mjs`](./starter.mjs) named `answer.mjs` without opening the [solution](./solution.md). Your job is to retain exactly the same ticket view and error behavior but start both independent asynchronous reads before either finishes. The checker tests overlapping starts using a held promise; it does not guess concurrency from noisy wall-clock milliseconds.

```sh
node check.mjs ./answer.mjs # expected PASS after your fix
node check.mjs starter.mjs  # expected FAIL
node check.mjs solution.mjs  # expected PASS
node check.mjs               # expected usage error (exit 2)
```

The checker imports and runs the file you give it, so use only code you trust. Read [solution.md](./solution.md) after the exercise and explain how its improvement might become worse under a saturated database pool.

**Recap:** start with an observed symptom, identify the actual waiting boundary, change one independent wait, preserve correctness, and compare repeated measurements with failures in view. Optimization without a diagnosis is guessing.

[Previous chapter](../74-dependency-and-pool-bottlenecks/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../76-scaling-decisions-threads-processes-or-replicas/README.md)

## Further reading

- [MDN: `Promise.all()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all): result order and rejection behavior.
- [Node.js globals](https://nodejs.org/api/globals.html): `fetch()` and `AbortSignal` for per-request deadlines.
- [node-postgres Pool](https://node-postgres.com/apis/pool): the limit that overlapping queries compete for.
- [Don't Block the Event Loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop): the other common cause of slow requests.

[Verification record](../../docs/verification/75-performance-debugging-laboratory.md)

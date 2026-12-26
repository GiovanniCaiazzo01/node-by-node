# 68. Node.js event-loop metrics

A ticket endpoint becomes slow under load. The Chapter 67 response-time measurements tell you **what the client experienced**, but not whether JavaScript prevented the server from handling other work. How can you observe the event loop itself?

This chapter measures a quiet period and a short blocking calculation in one Node.js process. You will learn to read three signals that are often confused: event-loop delay, event-loop utilization and process CPU time.

## 68.1 Delay: how late was the event loop?

The **event loop** runs callbacks when Node.js has a chance to process them. If synchronous JavaScript holds the thread, timers and ready I/O callbacks cannot execute there until it returns (Chapters [8](../08-the-event-loop-and-timers/README.md) and [9](../09-microtasks-nexttick-and-starvation/README.md)).

`monitorEventLoopDelay()` in `node:perf_hooks` measures this with a repeating timer. The `resolution` option sets the timer interval, which is 10 ms here. The histogram records the time between timer callbacks **in nanoseconds**.

**Every sample includes the interval itself.** With `resolution: 10`, an idle process reports about 10 ms, not zero. A reading of 60 ms means the loop was roughly 50 ms late. Compare readings only when they use the same resolution.

Start the monitor with `.enable()`, let the loop run, then read `count`, `percentile(95)` and `max`. Stop it with `.disable()` in `finally`. A short window can have **no samples**. Report `null` then, not a reassuring zero.

A p95 of 50 ms means that about 95% of the **recorded samples** were at or below 50 ms. It does not mean that 95% of HTTP requests finished within 50 ms. The Chapter 67 p95 measures request durations, which is a different distribution.

Node.js 26.5 added a `samplePerIteration` option that samples once per loop iteration instead. Its results are not comparable with the timer-based readings used here.

## 68.2 Utilization: how busy was the event loop?

`performance.eventLoopUtilization()` (ELU) reports cumulative event-loop active and idle times in **milliseconds**, plus a utilization fraction. Pass an earlier returned snapshot to measure a **delta** rather than reporting all time since startup:

```js
const before = performance.eventLoopUtilization();
// Do some work after the event loop has started.
const elapsedLoop = performance.eventLoopUtilization(before);
console.log(elapsedLoop.utilization); // fraction between 0 and 1
```

ELU is **not** CPU utilization. A thread blocked in `spawnSync()` shows very high ELU while using little CPU. ELU also says nothing about how long PostgreSQL takes while JavaScript awaits a query. Take snapshots after the event loop has started, because before that the values can be zero.

For another perspective, `process.cpuUsage(previous)` gives **user and system CPU microseconds** consumed by this process during an interval. To compare CPU time to wall time, calculate `(user + system) / (wallMs * 1_000) * 100`. This is **process CPU time per elapsed time**, not machine-wide CPU load. It can exceed 100% when multiple CPU threads work in parallel.

## 68.3 Observe waiting and blocking

Run the example:

```sh
cd chapters/68-nodejs-event-loop-metrics
node --version   # Node 22 or newer
node example.mjs
```

The output has this **shape**; the measured values are different each time:

```text
waiting: samples=<count>, p95=<measured ms>, max=<measured ms>
  event-loop utilization=<measured %>, process CPU/wall=<measured %>
blocking: samples=<count>, p95=<measured ms>, max=<measured ms>
  event-loop utilization=<measured %>, process CPU/wall=<measured %>
Actual values vary. This is one process, not a service capacity result.
```

[`monitor.mjs`](./monitor.mjs) creates a fresh histogram for each window and disables it even if the work throws. The first window waits on a timer. The second waits briefly, runs a synchronous loop for roughly 100 ms, then yields so the late sampling callback can run. Both windows also include a short tail for sampling.

Compare the two windows. The waiting window's delays should sit near the 10-ms interval, while the blocking window's maximum should be around 100 ms or more, with much higher ELU. With so few samples, the p95 can equal the maximum. Garbage collection and other programs also affect the readings, so repeat a measurement before trusting it.

## 68.4 Practice: summarize readings safely

Try the [independent lab](./lab.md), starting from [`starter.mjs`](./starter.mjs). The starter contains a realistic instrumentation bug: it labels nanoseconds as milliseconds and calls ELU a CPU percentage. Your implementation must make the units explicit and handle an empty histogram.

After your attempt, read the [explained solution](./solution.md). Test with:

```sh
node --test metrics.test.mjs
node check.mjs solution.mjs
node check.mjs starter.mjs  # expected failure, exit 1
```

**Recap:** client latency shows how long users waited. Event-loop delay shows how late timers ran, on top of the sampling interval. ELU shows how much of the time the loop was active. Process CPU/wall shows how much CPU time the whole process used. Chapter 69 uses a CPU profile to find the function responsible.

[Previous chapter](../67-performance-experiments-and-baselines/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../69-cpu-profiling-and-flame-graphs/README.md)

## Further reading

- [Node.js performance hooks](https://nodejs.org/api/perf_hooks.html): `monitorEventLoopDelay()`, its histogram and `eventLoopUtilization()`.
- [`process.cpuUsage()`](https://nodejs.org/api/process.html#processcpuusagepreviousvalue): user and system CPU time.
- [Don't Block the Event Loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop): why blocking work affects every client.

[Verification record](../../docs/verification/68-nodejs-event-loop-metrics.md)

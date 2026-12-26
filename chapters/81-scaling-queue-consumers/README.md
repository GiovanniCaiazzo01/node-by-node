# 81. Scaling queue consumers

A Support Desk worker sends ticket-status notifications. One worker is falling behind, so you launch a second process. Each worker handles two notifications at a time. **Have you doubled useful throughput, or just doubled the pressure on the same email gateway?**

In [Chapter 60](../60-bullmq-and-durable-job-queues/README.md), a BullMQ producer put work into Redis and a separate worker could pick it up later. [Chapter 61](../61-retries-idempotency-and-dead-letters/README.md) explained retries and repeated effects. [Chapter 80](../80-a-bounded-cpu-worker-service/README.md) bounded a CPU Worker pool inside one process. Now we distinguish the capacity of **one queue consumer** from the capacity of **all consumers together**.

## 81.1 Two kinds of limits

A **consumer** is a process that takes queued jobs and runs their processor functions. Its **local concurrency** is the maximum number of jobs that process may handle at the same time. With two consumers and `concurrency: 2` each, the fleet can attempt up to four jobs concurrently, if no other shared limit applies.

But both consumers may use the same limited downstream service. Imagine that this exercise's email gateway allows three simultaneous requests. Four running processors would exceed that shared budget even though neither worker exceeded its own limit.

```text
Redis queue ─── consumer A: up to 2 jobs ──┐
             └─ consumer B: up to 2 jobs ──┴── gateway: shared budget 3
```

A **global concurrency limit** caps jobs across the fleet. Modern BullMQ provides `await queue.setGlobalConcurrency(3)` for a queue, alongside each `Worker`'s local `concurrency` option. This coordinates job activation through BullMQ's shared backend. It does **not** enforce a gateway's own request limit when other applications also use that gateway. Nor does it limit unrelated queues.

Do not confuse *concurrency* (jobs active at one time) with *rate* (jobs started per second). BullMQ also supports queue rate limiting. For a gateway that permits at most ten starts per second **and** at most three requests in flight, both controls may be needed. The three-slot budget here is invented for the exercise; a real provider documents its own.

## 81.2 Run two real Node consumer processes

The first demonstration needs Node.js 22 or newer, with no Redis or npm installation. From the repository root:

```sh
cd chapters/81-scaling-queue-consumers
node example.mjs
node --test fleet.test.mjs
```

[example.mjs](./example.mjs) calls a small coordinator in [fleet.mjs](./fleet.mjs). It forks two independent Node processes running [consumer.mjs](./consumer.mjs). The coordinator offers eight simulated notification jobs, receives completion messages over inter-process communication (IPC), and keeps at most two jobs active per child **and three jobs across both**. Each child waits on a short timer in place of a gateway call.

The [capacity decision](./capacity.mjs) checks the sum of active work before assigning another job. A request can be held back even if one process still has a free slot. This is the behavior to notice: **adding workers does not create downstream capacity**. The example reports completed jobs, how many distinct process IDs acknowledged work, and the observed high-water marks.

**A shared limit also sets a minimum duration.** Eighteen jobs with three slots need at least six rounds. If each job takes 900 ms, the batch needs about **5.4 seconds**, however many consumers you add. A fixed five-second timeout would report healthy work as a failure. [The coordinator](./fleet.mjs) therefore calculates its timeout from the job count and delay. `node --test fleet-deadline.test.mjs` runs this case.

The coordinator keeps its job list in memory, so a crash loses it. That is the part a real queue takes over: BullMQ persists job states in Redis and shares the limit between hosts.

## 81.3 Translate the limits to BullMQ

On a real shared BullMQ queue, the two settings serve different purposes:

```js
const queue = new Queue('ticket-notices', { connection });
await queue.setGlobalConcurrency(3); // across workers for this queue

const worker = new Worker('ticket-notices', processNotice, {
  connection,
  concurrency: 2 // at most two active jobs on this worker
});
```

Both processes must use the same queue name and backing Redis. The queue-wide setting does not turn two Node processes into one event loop. For I/O-bound work, local concurrency overlaps waits. CPU-heavy processors can block their event loops and risk stalled jobs; use the earlier worker-thread lesson or a sandboxed processor when that workload warrants it.

The optional [live demo](./live-demo.mjs) starts two BullMQ worker processes with local concurrency two, sets a queue-wide cap of three and samples the queue's active count. It uses a random per-run queue name and a simulated 250-ms downstream wait.

From this chapter directory, start or reuse the [disposable Redis from Chapter 56](../56-redis-data-structures-and-clients/README.md). If starting it fresh, make sure port `127.0.0.1:16379` is free. The lockfile pins BullMQ and its Redis client, `ioredis`.

```sh
docker compose -p node-by-node-ch56 -f ../56-redis-data-structures-and-clients/compose.yaml up -d --wait --wait-timeout 45
npm ci
npm run demo:live
```

If the demo reports that Redis is unavailable, repeat the Compose startup command, then rerun `npm run demo:live`. The queue client allows two seconds for a Redis command and gives up after one reconnect attempt.

When you are finished with Redis, use the [Chapter 56 cleanup command](../56-redis-data-structures-and-clients/README.md#566-stop-the-disposable-redis-instance).

Look for eight completed jobs, an observed peak of three and confirmation that the demo removed its queue. The peak is sampled, so a lower reading does not show that the full cap was exercised. The demo deletes its queue at the end, so point it only at a disposable Redis.

## 81.4 More consumers can amplify failures

If a gateway fails, every consumer may start retries. Without sensible backoff, workers may hammer the same failing dependency at once. [Chapter 61](../61-retries-idempotency-and-dead-letters/README.md) showed `attempts` and backoff and explained why one event needs a stable idempotency key. Scaling consumers **does not** turn at-least-once job processing into exactly-once effects. A worker might succeed at an external call and crash before acknowledging the job. A replay still needs destination-side duplicate protection.

A larger consumer fleet can also create more database pools, Redis connections and concurrent HTTP requests. When failures rise, measure waiting, active, delayed and failed jobs, age of the oldest unfinished work, downstream 429/503 responses, retry attempts, completed jobs per second and connection-pool waits. Consider a shared concurrency cap, sensible retry backoff, and a distinct rate limit. When a dependency is overloaded, *lowering* worker concurrency can increase successful completions.

BullMQ `Worker.close()` waits for active work to finish during a graceful shutdown. A forceful crash can cause job reprocessing through stalled-job recovery. [Chapter 83](../83-rolling-deploys-shutdown-and-health/README.md) returns to shutdown deadlines. Do not assume a queue has become empty just because its waiting count is zero: jobs can also be active or delayed.

## 81.5 Your lab

The [starter](./starter.mjs) selects a locally free consumer without checking the shared budget. With active counts `[2, 1]`, it incorrectly admits a fourth gateway call. Fix it using [lab.md](./lab.md), then consult the [explained solution](./solution.md).

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs  # expected exit 0
node check.mjs ./starter.mjs   # expected exit 1: shared limit bypass
```

**Recap:** A worker's local concurrency limit controls only its own processing. A queue-wide limit can coordinate jobs across BullMQ consumers, but the real downstream budget, retry behavior and duplicate side effects still need separate controls. Scale the consumer fleet from measured backlog and successful work, not just from the number of available CPU cores.

[Previous chapter](../80-a-bounded-cpu-worker-service/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../82-containers-and-runtime-resource-limits/README.md)

## Further reading

- BullMQ [worker concurrency](https://docs.bullmq.io/guide/workers/concurrency) and [global concurrency](https://docs.bullmq.io/guide/queues/global-concurrency): the two limits in this chapter.
- BullMQ [global rate limit](https://docs.bullmq.io/guide/queues/global-rate-limit): starts per interval, across all workers.
- BullMQ [stalled jobs](https://docs.bullmq.io/guide/jobs/stalled) and [graceful shutdown](https://docs.bullmq.io/guide/workers/graceful-shutdown): what happens to a job when its worker stops.
- BullMQ [job counts](https://docs.bullmq.io/guide/jobs/getters): waiting, active, delayed and failed jobs.

[Verification record](../../docs/verification/81-scaling-queue-consumers.md)

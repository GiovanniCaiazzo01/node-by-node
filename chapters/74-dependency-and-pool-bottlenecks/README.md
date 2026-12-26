# 74. Dependency and pool bottlenecks

The Support Desk API can have an idle event loop and still be slow. Two database connections might be busy while dozens of ticket requests wait for a free one. **Is the database query slow, or is the request spending its time waiting to begin?** Those are different problems.

Start with a small HTTP dependency on your own machine. That example needs only Node.js 22 or later. An optional PostgreSQL run then shows where the wait moves when the driver has fewer connections than the application admits. This chapter builds on [connection pools in Chapter 39](../39-connection-pools-and-overload/README.md), [repeatable measurements in Chapter 67](../67-performance-experiments-and-baselines/README.md) and [service objectives in Chapter 73](../73-latency-throughput-and-service-objectives/README.md).

## 74.1 A request has more than one clock

Consider a ticket lookup:

```text
arrival -> wait for a free slot -> call dependency -> response
             queueMs              serviceMs
           |-------------- totalMs --------------|
```

**Queue time** is time waiting to start work after admission. **Service time** is time after the slot is granted, including the dependency call and the code around it. **Total time** in this model is their sum. A real HTTP request also spends time on routing, authorization and serialization.

If a request waits 80 ms and spends 20 ms on its dependency, reporting just the 20 ms makes the caller's 100 ms look like 20 ms. It also invites the wrong fix. You cannot tell whether a pool is too small, a query is expensive, a connection leaked, or upstream traffic grew just from one p95 number.

A **connection pool** keeps a limited set of reusable database connections. The `pg` package exposes `totalCount`, `idleCount` and `waitingCount` for *one pool*. It also supports a connection-acquisition timeout. That timeout is not the same as a statement execution limit. A `pg` pool is not shared across independent Node processes. A service with four processes can have four separate pools, each using its own connection budget.

## 74.2 Bound work before it enters a dependency

The [small gate](./gate.mjs) admits at most **two active** and **two waiting** tasks. A fifth simultaneous submission is rejected immediately with `OverloadedError`. The gate starts a queued task only after an active task settles. It releases the slot even when work rejects.

Try the [example](./example.mjs):

```sh
cd chapters/74-dependency-and-pool-bottlenecks
node --version
node example.mjs
```

The example runs a disposable `node:http` server bound to `127.0.0.1` on an ephemeral port. Its synthetic ticket lookup uses a 45-ms timer. Six tasks are offered synchronously, with two running, two queued and two rejected before they can call the server:

```text
Immediately after admission: {"active":2,"waiting":2,"peakActive":2}
Observed outcomes: {"offered":6,"completed":4,"successes":4,"failures":0,"overloads":2,...}
The measured timings vary; they are not a capacity benchmark.
```

The ellipsis stands for the measured percentiles, which vary on every run. A production queue would also need cancellation, a deadline for waiting requests and a shutdown policy. This gate has none of them.

Rejecting work promptly protects a downstream limit, but it is a user-visible failure. An HTTP API might return `503` with an appropriate retry policy. Do not silently call rejection a success, and do not assume raising the concurrency limit helps. More simultaneous SQL queries can increase lock contention or overwhelm PostgreSQL.

## 74.3 Read the dependency's own signals

A local gate shows *application admission*, not what is happening inside other pools. Diagnose the real boundary separately:

| Dependency | A useful observation | What it does **not** prove |
| --- | --- | --- |
| PostgreSQL via `pg` | Pool `waitingCount`, checkout time, query time; server-side activity and locks | That raising `max` will increase throughput |
| Redis | Client timeouts and command timings; Redis latency events | That every slow request is caused by Redis command execution |
| Outbound HTTP | Time to acquire a client slot, downstream response timing, timeouts and failures | That a fast connection means a fast endpoint |
| BullMQ | Waiting job count and job processing duration, measured with an explicit timestamp policy | That more concurrent workers will improve a saturated dependency |

Redis server latency monitoring measures selected **server-side** events, not the total time a Node client spent waiting, connecting and receiving a response. BullMQ's worker `concurrency` can overlap asynchronous I/O, but it is not permission to exceed the database's capacity.

### Measure checkout on a real PostgreSQL pool

The [PostgreSQL example](./postgres-pool.mjs) offers the same six simultaneous requests as the HTTP example and refuses two at the application boundary. Here the gate admits four immediately and leaves any waiting to `pg`. Both runs use the same read-only query with a deliberate 45-ms server delay. Only the warmed pool's capacity changes, from two to four connections.

From this chapter's directory, use npm and the disposable Chapter 29 database. If it is already running on port 55432, keep its original `DESK_PG_PASSWORD` exported and skip the next block. To start a separate disposable project on a free port 55432, choose a password and run:

```sh
export DESK_PG_PASSWORD='choose-a-disposable-password'
docker compose -p node-by-node-ch74 -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml up -d --wait db
```

With either disposable project running, use:

```sh
npm ci
npm run measure:postgres
```

Both rows should report six offered, four completed and two overloads. With two connections, `peakWaiting` reaches two. With four connections, it stays at zero. `p95QueueMs` measures the time from requesting a client until checkout. `p95ServiceMs` measures the SQL round trip as seen by Node.js. Compare the two rows to see whether the added time appears before or during the query. Each p95 is the largest of only four measured attempts, so treat these numbers as a timing illustration. The query sleeps on purpose and says little about the capacity of a real ticket lookup.

The script prints both rows after it checks the outcome counts and closes both pools. If it exits 2 with `SETUP`, check the npm install, the database and the password, then retry. A failed measurement or pool close exits 1. The script writes no database rows. If you created the disposable project above, remove its containers and data volume when finished.

Each query call has a four-second client deadline in addition to PostgreSQL's two-second statement deadline. If a query fails, the script discards its connection and exits without printing a partial comparison. See the [node-postgres client options](https://node-postgres.com/apis/client) for both settings.

```sh
docker compose -p node-by-node-ch74 -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml down -v
```

## 74.4 Keep errors in the denominator

The [reporter](./report.mjs) accepts `ok`, `failed` and `overloaded` attempts. For completed work it expects separate nonnegative `queueMs` and `serviceMs`. It calculates three **nearest-rank p95** values: for queue time, service time and **per-attempt total time**. It calculates total p95 from each attempt's *sum*, not by adding the two individual p95 values. An overloaded attempt counts in offered traffic but has **no invented service duration**; if all attempts are rejected, latency p95 is `null`.

The summary shows where time went, not why. Compare similar workloads, offered load, errors and dependency health before deciding whether to optimize SQL, reduce the arrival rate, bound a queue, or consider a pool-size change. A healthy event loop does not mean the downstream database is healthy.

## 74.5 Independent practice

Follow the [lab](./lab.md) and fix a copy of [`starter.mjs`](./starter.mjs) named `answer.mjs`. It discards rejected requests and omits queue time from total latency. Do not inspect [solution.md](./solution.md) until you have tried the lab. Then run:

```sh
node check.mjs ./answer.mjs  # expected PASS after your fix
node --test pressure.test.mjs
node check.mjs solution.mjs   # expected PASS
node check.mjs starter.mjs    # expected FAIL for the wrong offered count
```

The checker imports and runs the file you give it, so use only code you trust. The tests also fill the real gate and check that a failed task frees its slot.

**Recap:** dependency execution time, wait time and rejected work answer different questions. Bound waiting, release resources after failures, and measure both your application boundary and the actual downstream system before increasing concurrency.

[Previous chapter](../73-latency-throughput-and-service-objectives/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../75-performance-debugging-laboratory/README.md)

## Further reading

- [node-postgres Pool](https://node-postgres.com/apis/pool): pool size, waiting clients and acquisition timeout.
- [PostgreSQL `pg_sleep`](https://www.postgresql.org/docs/18/functions-datetime.html#FUNCTIONS-DATETIME-DELAY): the delay used by the pool example.
- [Redis latency monitoring](https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency-monitor/): what the server records about slow events.
- [BullMQ worker concurrency](https://docs.bullmq.io/guide/workers/concurrency): overlapping jobs within one worker.

[Verification record](../../docs/verification/74-dependency-and-pool-bottlenecks.md)

# 76. Scaling decisions: threads, processes or replicas

Your Support Desk becomes slower under load. Should you start more JavaScript threads, more Node processes, or more copies of the entire service? **First identify what is waiting, what is busy, and which resource the new copies would share.** A bigger worker count is not a diagnosis.

[Chapter 75](../75-performance-debugging-laboratory/README.md) fixed one avoidable pair of sequential HTTP waits. [Chapter 68](../68-nodejs-event-loop-metrics/README.md) measured event-loop delay and utilization. [Chapter 18](../18-worker-threads-and-cpu-bound-work/README.md) introduced Worker threads; [Chapter 19](../19-child-processes-and-ipc/README.md) introduced child processes. We now compare where each tool runs work and what happens when it fails.

## 76.1 Start with the bottleneck

For a support-desk request that spends most of its time awaiting PostgreSQL, using Worker threads to perform the same SQL calls does not make the database faster. Asynchronous I/O already allows the Node event loop to handle other requests while a query is pending. Use evidence of dependency queueing and pool wait before increasing concurrency.

If a synchronous JavaScript calculation monopolizes the event loop, a **Worker thread** can run the calculation on another JavaScript thread. Both threads belong to one Node process. They have separate JavaScript execution contexts and normally communicate by copied messages; they *can* explicitly transfer or share certain memory. A Worker adds memory, message and lifecycle costs. Spawning one for every tiny task is often wasteful; Chapter 80 will apply a bounded pool under request load.

A **child process** is a separately running operating-system process. It has its own V8 instance, memory, event loop, and failure boundary. `child_process.fork()` starts another Node process and supplies an inter-process communication (IPC) channel, but IPC is not a shared JavaScript object. A process crash does not automatically stop its peers, yet a supervisor still needs to detect and replace failed workers.

A **replica** is an independently started copy of a service, often on another port, machine or container. It normally contains its own Node process (or processes). Replicas need a way to receive traffic, such as a load balancer; that traffic distribution belongs to Chapters 77–78. Replicas do not share local variables, sessions or caches simply because they execute the same source code.

| When measurements show... | A possible next experiment | What it does **not** fix |
| --- | --- | --- |
| Mostly pending native HTTP/SQL I/O | Bounded async operations and dependency tuning | Slow database queries or an exhausted shared pool |
| A long CPU-heavy JavaScript task | Reused `worker_threads` | Heavy SQL, process-level crash isolation or automatic speedup |
| Need independent OS failure or runtime boundaries | Child processes | Shared state, load balancing or restart policy |
| Need more independently scheduled service capacity | Replicas, with a distributor | Session consistency, downstream saturation or deployment safety |

Measure before and after with the same workload, and track errors and resource use as well as latency.

## 76.2 Observe the boundaries directly

Run the dependency-free [example](./example.mjs):

```sh
cd chapters/76-scaling-decisions-threads-processes-or-replicas
node example.mjs
```

It runs a small prime-counting task both on the main thread and in a real Worker, and checks that the results match. Then it starts two Node child processes with `fork()`, sends each a few messages and observes their independent counters. For example:

```text
CPU result matches: true (5133 primes)
Separate processes: true; counters A=2, B=1
Configured pool slots: 30; available: 26; fits: false
```

The first line shows that the Worker computes the same answer. The second shows that separate processes do not share state. The third is explained in the next section. There is no HTTP traffic or PostgreSQL server here.

Read [topologies.mjs](./topologies.mjs) after running it. The Worker is terminated in `finally`; each child process is disconnected and awaited. Messages have request IDs; the parent has a three-second demonstration deadline. Terminating a Worker or process does not undo work it has already done elsewhere, such as a database write. The example starts a new Worker for one task; under real load, reuse Workers as in the [Chapter 18 pool](../18-worker-threads-and-cpu-bound-work/README.md).

## 76.3 More replicas can overload a shared dependency

Suppose each replica creates its own `pg` connection pool. Three processes with a pool maximum of ten connections can potentially configure **30** database connections. If the database allows 32 for this exercise but six are reserved for administration and other clients, only 26 remain. The plan does not fit the chosen budget, even if the Node processes have spare CPU. Real `pg` pools create connections on demand; configured maxima are not measurements of open connections.

When you size a Worker pool or choose a process count, start from [`os.availableParallelism()`](https://nodejs.org/api/os.html#osavailableparallelism) rather than `os.cpus().length`. It estimates CPU parallelism only and says nothing about how many connections your database can spare.

## 76.4 Your lab

Fix the deliberately incorrect budget calculation in [the lab](./lab.md) without looking at [the solution](./solution.md). The [starter](./starter.mjs) counts one pool but forgets that every independent replica can own another. The [reference solution](./solution.mjs) checks total configured slots, reservation and invalid inputs.

```sh
node check.mjs ./answer.mjs     # expected to pass after your changes
node check.mjs starter.mjs       # expected to fail for omitted pool multiplier
node check.mjs solution.mjs      # expected to pass
node --test scaling.test.mjs    # real Worker and child processes, plus budget tests
```

**Recap:** threads let CPU-bound JavaScript run alongside the main event loop; processes provide a separate runtime and failure boundary; replicas are deployed service copies. Each consumes resources and may multiply load on the same database or queue. Choose based on the measured bottleneck and on your failure and state requirements.

[Previous chapter](../75-performance-debugging-laboratory/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../77-cluster-in-practice/README.md)

## Further reading

- [Node.js Worker threads](https://nodejs.org/api/worker_threads.html): message passing, shared memory and pooling advice.
- [Node.js child processes](https://nodejs.org/api/child_process.html): `fork()`, IPC and process lifecycle.
- [Node.js cluster](https://nodejs.org/api/cluster.html): several processes sharing one port, covered in the next chapter.
- [node-postgres Pool](https://node-postgres.com/apis/pool): how each pool opens and limits connections.

[Verification record](../../docs/verification/76-scaling-decisions-threads-processes-or-replicas.md)

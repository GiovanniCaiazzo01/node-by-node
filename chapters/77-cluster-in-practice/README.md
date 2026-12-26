# 77. Cluster in practice

Your Support Desk runs on one Node process. If that process dies, the HTTP listener disappears. Starting two worker processes sounds safer, but **what happens to requests, counters and active users when one worker dies?** This chapter lets you watch a real cluster lose a worker.

[Chapter 76](../76-scaling-decisions-threads-processes-or-replicas/README.md) compared threads, child processes and replicas. [Chapter 19](../19-child-processes-and-ipc/README.md) explained process isolation and inter-process communication (IPC). Here we use the built-in `node:cluster` module to put two independent Node **processes** behind one local HTTP listening port.

## 77.1 One port, separate memories

A **primary** process starts worker processes with `cluster.fork()`. Workers call `server.listen()` with the same network address. The cluster module coordinates the shared listening port. Two unrelated servers binding the same address would fail with `EADDRINUSE`.

```mermaid
flowchart LR
  C["Clients"] --> P["Primary: owns the port"]
  P --> W1["Worker 1: own memory and event loop"]
  P --> W2["Worker 2: own memory and event loop"]
  W1 -. "exit event" .-> P
  P -. "fork replacement" .-> W3["New worker: empty memory"]
```

By default, the primary accepts each connection and hands it to a worker in round-robin order. Windows is the exception: there, the operating system decides which worker accepts. In both cases Node distributes **connections, not requests**. With keep-alive, every request on one connection goes to the same worker, so a few busy clients can load the workers unevenly.

Each worker still has its **own memory and event loop**. If a worker increments a JavaScript variable, other workers do not see that value. This matters for ticket caches, session state, in-memory rate limits and counters: they cannot be treated as shared authoritative data. Keep shared state in a store that all workers can reach, such as PostgreSQL or Redis.

Our workers expose `GET /count`. A successful response includes the worker's operating-system process ID (`pid`) and a local request counter. Each worker listens on `127.0.0.1` with `listen(0)`. In a cluster, all workers that call `listen(0)` receive the same random port.

## 77.2 Run the failure experiment

```sh
cd chapters/77-cluster-in-practice
node --version
node example.mjs
```

Read [example.mjs](./example.mjs) as the controller and [cluster-service.mjs](./cluster-service.mjs) as the primary and worker implementation. The controller launches a real primary process. The primary starts two real workers, and both listen on the same port. The controller sends eight HTTP requests and asks **each worker directly over IPC** for its local counter. Each HTTP request closes its connection, so the primary can assign the next one to another worker.

Next, the controller tells the primary to simulate one worker failure. That chosen worker exits with code `17`. The primary observes `cluster.on('exit')`, uses its remaining replacement budget to fork one new worker, and waits for it to listen. The controller checks that the surviving worker kept its earlier counter, while the replacement starts at zero. It makes another HTTP request to verify that the shared port is still serving.

Output has this shape (process IDs and request distribution vary):

```text
RESULT {"portShared":true,"firstPids":[...],"handledBefore":[4,4],"failedPid":...,"newPid":...,"replacementStartsAtZero":true,"httpAfterRestart":200}
```

The controller waits for the replacement before it sends another request, so this run shows recovery, not zero downtime. A request that a worker is handling when it crashes is lost. The primary is also a single point of failure: if it dies, nothing accepts connections or replaces workers.

## 77.3 A worker exit does not restart itself

The `exit` event reports that a worker ended and supplies an exit code or signal. Node does not choose your desired worker count, restart policy or shutdown behavior. The primary has to decide whether a new worker should be created.

A naive handler might call `cluster.fork()` on **every** `exit`. This creates two risks. A worker that fails repeatedly could cause a rapid restart loop, and workers intentionally disconnected during shutdown could be replaced even though the service is trying to stop. This lesson allows **one** replacement and then stops replacing workers. A real policy would usually limit restarts per time window and add a delay between them.

[plan.mjs](./plan.mjs) separates the decision from cluster events. It asks how many processes are missing, how many replacement launches remain, and whether shutdown has begun. After the failure experiment, the primary sets its `stopping` flag **before** `cluster.disconnect()`. It then waits for the workers to disconnect rather than creating another worker in response to their normal exits. Node also sets `worker.exitedAfterDisconnect` to `true` for a worker that left through `disconnect()`, which lets an `exit` handler recognize a single planned stop.

Long-running connections can delay a graceful disconnect. The demonstration kills workers that are still running after three seconds, which abandons their in-flight work. Read [Chapter 45](../45-configuration-startup-and-graceful-shutdown/README.md) before choosing real service shutdown semantics.

## 77.4 Try the lab

In [the independent lab](./lab.md), repair the unsafe replacement plan. First decide what should happen during shutdown and when the restart budget is exhausted. Then compare your implementation to [the explained solution](./solution.md).

```sh
node check.mjs starter.mjs    # expected to fail on shutdown policy
node check.mjs solution.mjs   # expected to pass
node --test cluster.test.mjs # includes a real HTTP/cluster/restart run
```

**Recap:** Cluster helps multiple Node processes listen on one port, but each worker has private memory. A primary can replace a failed worker, yet it must distinguish failure from shutdown and bound repeated crashes. Chapter 78 will compare independently deployed replicas and external load balancing.

[Previous chapter](../76-scaling-decisions-threads-processes-or-replicas/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../78-replicas-and-load-balancing/README.md)

## Further reading

- [Node.js cluster](https://nodejs.org/api/cluster.html): connection distribution, worker events and `disconnect()`.
- [Node.js child processes](https://nodejs.org/api/child_process.html): the `fork()` and IPC mechanisms that cluster builds on.
- [Node.js HTTP](https://nodejs.org/api/http.html): server timeouts and closing connections.

[Verification record](../../docs/verification/77-cluster-in-practice.md)

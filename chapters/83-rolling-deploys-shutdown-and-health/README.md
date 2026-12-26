# 83. Rolling deploys, shutdown and health

Your Support Desk API is serving a ticket request when a new version is ready. You want to replace the old process, but its request has not finished. **How do you stop sending new work to the old process without dropping work that has already started?**

A **rolling deployment** replaces service replicas gradually rather than stopping all of them together. It only helps availability when new replicas actually become ready, traffic stops reaching old ones, and the old ones have enough time to finish work. Replacing a process is not the same as making every request succeed.

## 83.1 Three different moments

Recall the independent replicas from [Chapter 78](../78-replicas-and-load-balancing/README.md) and the signal handling introduced in [Chapter 82](../82-containers-and-runtime-resource-limits/README.md). They now meet in one lifecycle:

```mermaid
sequenceDiagram
    participant C as Controller
    participant O as Old replica
    participant N as New replica
    C->>N: start
    N-->>C: /ready 200
    C->>O: SIGTERM
    Note over O: draining: /ready 503, new work 503
    O-->>C: finishes accepted work
    Note over O: closes server, then database pool
    O-->>C: exits
```

**Liveness** means the process can still answer a simple check. **Readiness** means it should be selected for new work. **Draining** means the process is withdrawing from service while finishing accepted work. During drain, the local example keeps `/live` at HTTP 200 but changes `/ready` to 503. It also refuses *new* ticket requests with 503 even if the caller reached the old address directly.

Why both readiness and request admission? Load balancers learn health asynchronously. A previously established connection can still deliver a request while target removal is in progress. Readiness only advises the balancer; admission enforces the decision. The [policy module](./policy.mjs) holds both rules.

## 83.2 A new replica first, then an old replica leaves

Open [example.mjs](./example.mjs) and [replica.mjs](./replica.mjs). The controller starts a real Node child process called `old`, waits for its listening port and checks readiness. It then starts a second independent process called `new` and confirms it is ready **before** sending `SIGTERM` to the first one. An orchestrator such as Kubernetes follows the same order on a larger scale.

The old replica has one controlled Support Desk ticket request that stays open until the controller sends `release` over child-process IPC. The IPC message stands in for slow work that finishes at a time we control. The old server reports `hold-started` so the test can prove the request began *before* shutdown. Then the controller sends `SIGTERM`.

On signal, the replica changes phase immediately. For a short **700-ms demonstration window**, it keeps listening and answers `/ready` with 503, `/live` with 200, and `/tickets` with 503. A second `SIGTERM` does not launch a second shutdown. After the window, `server.close()` stops accepting new HTTP connections and waits for its active HTTP/1.1 request to finish. Only then does it release shared resources, which the example represents with a flag. Closing a real PostgreSQL pool earlier would break handlers that still need it.

While draining, every response also carries `Connection: close`. This detail matters behind a proxy that reuses connections. `server.close()` closes connections that are idle *at that moment*, but a busy one becomes idle again after its response and then stays open until its keep-alive timeout. Without the header, one finished request can hold the whole shutdown until the force deadline.

The controller uses a separate HTTP keep-alive connection to read the old replica's readiness before the signal. Once draining starts, it makes a ticket request over that same socket and verifies that [Node reused it](https://nodejs.org/api/http.html#requestreusedsocket) and the replica returns 503. The controller releases the held request before the deadline. The held request and a new request to the replacement both get HTTP 200.

## 83.3 A deadline means some work may still fail

What if the handler never finishes? The old process cannot wait forever. This exercise starts a **2,400-ms total shutdown deadline** when draining begins. If it expires, `server.closeAllConnections()` force-closes active HTTP/1.1 connections. The client sees a broken connection, yet its write may already have reached the database. `closeAllConnections()` does not cover upgraded protocols such as WebSockets or HTTP/2.

The deadline is short so that the example runs quickly. Choose a real one from how long your requests take.

**Test the deadline, not only the successful handoff.** The [forced-deadline test](./drain-deadline.test.mjs) sends `SIGTERM` but never sends `release`. `server.close()` waits for the unfinished request until the deadline closes its connection. The test checks that the client's request failed, the replica reported `forced: true`, and the process still cleaned up and exited normally.

A rolling release needs an external termination grace period long enough for readiness withdrawal **plus** expected in-flight work and resource cleanup. In Kubernetes, `terminationGracePeriodSeconds` sets that period: the Pod receives `SIGTERM`, then a forced kill if it is still running. `maxSurge` and `maxUnavailable` control how many replicas are added and withdrawn at a time.

A clean HTTP stop says nothing about background work. BullMQ workers and outbox relays need their own shutdown and replay steps.

## 83.4 Run a real loopback replacement

No database, Docker or npm packages are required. From the repository root, use Node.js 22 or newer:

```sh
cd chapters/83-rolling-deploys-shutdown-and-health
node example.mjs
node --test rollout.test.mjs drain-deadline.test.mjs
```

The controller runs the whole handoff and checks each step. Expected statuses are:

| Observation | HTTP status |
| --- | --- |
| Old `/ready` after drain begins | 503 |
| Old `/live` while draining | 200 |
| New `/tickets` request to the old replica on the pre-drain connection | 503 |
| Ticket already running before shutdown | 200 |
| Replacement `/tickets` | 200 |

The result JSON contains your run's process IDs and `refusedOnReusedSocket: true`. If the controller opens another connection for the refused request or the held request misses its deadline, the example fails.

## 83.5 Practice: readiness is not enough

The [lab](./lab.md) contains a subtle failure: the starter reports itself unready but still begins new ticket work while draining. Complete it before opening the [separate explained solution](./solution.md).

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs  # expected pass
node check.mjs ./starter.mjs   # expected failure
```

**Recap:** a safe replacement needs a ready successor, a draining predecessor, refusal of new work, a bounded chance for accepted work to complete and cleanup ordered after it. A deadline means that a slow request can still be lost, so retries must be safe.

[Previous chapter](../82-containers-and-runtime-resource-limits/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../84-overload-protection-and-fault-injection/README.md)

## Further reading

- [Node.js `server.close()`](https://nodejs.org/api/http.html#serverclosecallback) and [`server.closeAllConnections()`](https://nodejs.org/api/http.html#servercloseallconnections): which connections each one closes.
- [Kubernetes Pod termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination): the signal, the grace period and endpoint removal.
- [Kubernetes rolling updates](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#rolling-update-deployment): `maxSurge` and `maxUnavailable`.
- [Fastify server reference](https://fastify.dev/docs/latest/Reference/Server/): how `close()` treats requests that arrive during shutdown.

[Verification record](../../docs/verification/83-rolling-deploys-shutdown-and-health.md)

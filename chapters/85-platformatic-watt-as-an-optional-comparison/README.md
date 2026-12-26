# 85. Platformatic Watt as an optional comparison

Your Support Desk backend already runs with Node.js. Would running it under **Platformatic Watt** make it faster or easier to operate? A runtime may simplify how you start and monitor services, but it cannot make a slow SQL query disappear.

Watt is an application runtime that starts and supervises Node.js applications, optionally in several Worker threads. It does not replace Node.js, your Fastify routes or your PostgreSQL authorization. This chapter serves the same small ticket in two ways and builds a fair way to compare them. You can use the method for any runtime or framework, and you can do most of the chapter without installing Watt.

## 85.1 What are we comparing?

[Chapter 76](../76-scaling-decisions-threads-processes-or-replicas/README.md) separated threads, processes and replicas. [Chapter 80](../80-a-bounded-cpu-worker-service/README.md) bounded CPU Workers, and [Chapter 84](../84-overload-protection-and-fault-injection/README.md) refused work under overload. You still make those choices when a runtime manages the workers for you.

A **capability** in Watt is a package that hosts a particular kind of application. Our example uses `@platformatic/service`, whose plugin registers Fastify routes. Watt 3 reads a `watt.json` file, uses the `wattpm` command and requires Node.js **22.19.0 or newer**.

| Question | Native Node case | Watt case |
| --- | --- | --- |
| Who starts the server? | `node native.mjs` | `wattpm start` |
| How is the endpoint implemented? | `node:http` handler | Fastify plugin |
| Where is the ticket data? | Shared `ticket()` function | The same `ticket()` function |

Both answer `GET /tickets/101` with the same small JSON ticket and expose `GET /health`. They differ in *two* ways, though: the runtime and the HTTP framework. A latency difference could come from either. To isolate Watt, you would run the same Fastify application directly and under Watt.

## 85.2 Run the native case first

No npm installation is needed. With Node.js 22 or later:

```sh
cd chapters/85-platformatic-watt-as-an-optional-comparison
node example.mjs
```

[`example.mjs`](./example.mjs) starts the native server in a child process, and [`probe.mjs`](./probe.mjs) sends requests from the parent. The separate process matters. If the load generator and the server shared one event loop, each would delay the other and the timings would describe both.

The probe sends four warm-up requests, then 40 measured requests with at most four in flight. When a response finishes, that client slot starts the next request. This is a **closed-loop** workload: slow responses reduce the load, unlike independent users who keep arriving. The report contains successes, failures, p50 and p95 response times and elapsed time. The numbers depend on your machine, so there is no expected value.

A fair probe needs a few rules, and each one prevents a specific mistake:

- **Warm up with the same concurrency as the measurement.** Sequential warm-up requests would prepare one connection, not four.
- **Check every response.** The probe compares the parsed ticket, so a fast wrong answer counts as a failure. Field order does not matter, because JSON objects are unordered.
- **Refuse redirects and bodies over 8 KiB.** Otherwise the probe could time another server or a different amount of work.
- **Stop if a warm-up request fails.** There is no point in timing a broken service.

To probe a server you started yourself, use two terminals:

```sh
PORT=3041 node native.mjs
# In a second terminal, in this chapter:
node probe.mjs http://127.0.0.1:3041 80 4
```

The last two arguments are the number of measured requests and the concurrency. Stop the server with Ctrl-C.

## 85.3 The optional Watt implementation

The [`watt-app` directory](./watt-app/) contains a Watt 3 configuration, a Fastify plugin and npm scripts. From this chapter's directory, use Node.js **22.19.0+** and npm network access:

```sh
(
  set -e
  cd watt-app
  node --version
  npm ci --engine-strict --ignore-scripts
  npm ls wattpm @platformatic/service --depth=0
  PORT=3042 npm run build
  PORT=3042 npm start
)
```

Wait for Watt to report its listening address. From a second terminal in the parent chapter directory, check it and run the probe:

```sh
curl --fail http://127.0.0.1:3042/health
node probe.mjs http://127.0.0.1:3042 80 4
```

The configuration sets `runtime.managementApi` to `false`, because this exercise needs only the public HTTP routes. Watt's management commands need that API and a host that permits Unix-domain sockets.

### Check the HTTP contract before you compare latency

Before you interpret timings, check that both servers do the same job. [`contract.mjs`](./contract.mjs) sends three requests to each one:

- `GET /health` must return 200 and `{"ok":true}`.
- `GET /tickets/101` must return 200 and the exact ticket.
- An unknown route must return 404. The error body may differ between frameworks.

Leave Watt running on port 3042, start the native server on 3041 in another terminal, and run:

```sh
node contract.mjs http://127.0.0.1:3041 http://127.0.0.1:3042
```

### Repeated trials with alternating order

One faster run could reflect background load or a warm cache. [`paired.mjs`](./paired.mjs) checks the contract and then alternates the order: native then Watt, Watt then native, native then Watt. With both servers still running:

```sh
node paired.mjs http://127.0.0.1:3041 http://127.0.0.1:3042 3 80 4
```

The arguments mean three pairs, 80 measured requests per trial and four concurrent clients. The JSON report lists every trial and never names a winner. If something fails, the exit code and report show how far the experiment got:

| Where the run stops | Exit code | JSON report |
| --- | --- | --- |
| Invalid arguments | 2 | None |
| HTTP contract or first warm-up | 1 | None: nothing was measured |
| Later warm-up | 1 | `aborted`, with the earlier trials |
| Measured request | 1 | `aborted`, including the failed trial's counts |
| All pairs finish | 0 | `complete` |

An aborted report helps you find the fault. Do not use it to rank the servers: the surviving requests may be the easy ones.

Alternating removes one source of bias, but both servers share your machine, and the idle one still uses some memory and CPU. For a real decision, stop one server while you measure the other, repeat the runs, and also record CPU, memory, startup and shutdown behavior. Stop both servers with Ctrl-C when you finish.

The scripts have their own tests, which use only native Node.js servers:

```sh
node --test *.test.mjs
```

## 85.4 Lab: reject a misleading performance claim

The [lab](./lab.md) gives you measurement reports with invented numbers. The [starter](./starter.mjs) accepts a candidate only because its p95 is smaller, ignoring workload differences and failures. Fix `assess()` so that it checks for valid data, zero failed requests and matching conditions. Then read the [explained solution](./solution.md).

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs  # expected exit 0
node check.mjs ./starter.mjs   # expected exit 1
node check.mjs                 # expected usage error, exit 2
```

## Recap

A runtime can reduce orchestration work. CPU quotas, per-worker memory, database pool limits and ownership checks remain your job. Compare the operational properties you need, and count errors as well as latency. If the added runtime shows no benefit for your constraints, keep the simpler deployment.

[Previous chapter](../84-overload-protection-and-fault-injection/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../86-design-the-final-support-desk/README.md)

## Further reading

- [Watt overview](https://docs.platformatic.dev/docs/overview/what-is-watt): what the runtime manages for you.
- [Watt 3 integration guide](https://docs.platformatic.dev/docs/skills/watt/references/integration): Node.js requirements and setup.
- [Node.js child processes](https://nodejs.org/api/child_process.html): `fork()` and IPC, used to separate the probe from the server.

[Verification record](../../docs/verification/85-platformatic-watt-as-an-optional-comparison.md)

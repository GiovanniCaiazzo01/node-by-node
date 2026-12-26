# Goals and non-goals

_2026-11-09 revision. Defines the learning contract for node-by-node._

## North star

Teach a developer to build **correct, comprehensible, secure and observable Node.js services that scale by measurement and appropriate architectural choices**. Teach Node.js as a runtime and operational system, not merely a route-handler framework.

The continuous learning vehicle is the [Support Desk API project](PROJECT.md); its source code and scaling experiments make the outcomes observable.

## Audience and prerequisites

- Knows JavaScript fundamentals (functions, objects, promises) and basic TypeScript syntax.
- Is new to Node.js runtime internals, databases, distributed work and production operations.
- Uses Linux or macOS, nvm and npm. Docker Compose is introduced before it is needed.
- Reads the actual book and code in English. Assume no knowledge of Fastify, PostgreSQL, Redis or Kubernetes.

## Learning outcomes (verify with labs, not promises)

1. **Explain execution.** Trace a request from HTTP into JavaScript, the event loop, native asynchronous I/O and possible worker-pool work; distinguish concurrency from CPU parallelism.
2. **Choose a concurrency tool.** Compare awaiting native I/O, bounded promises, `worker_threads`, `child_process`, `cluster`, independent queue consumers and replicated services. Explain when each makes things worse.
3. **Build a correct service.** Implement Fastify endpoints, request validation, parameterized SQL, authentication, resource-level authorization, consistent errors and automated tests.
4. **Protect shared state.** Use transactions, connection pools, bounded queues, durable work, idempotency and controlled retries. Reproduce a failure and show why a naive solution loses work.
5. **Measure, then improve.** Establish a repeatable load-test baseline, record throughput, error rate, latency percentiles, CPU, event-loop delay/utilization, memory and relevant dependency limits. Identify the bottleneck before changing architecture.
6. **Operate a service.** Add structured logs, request correlation, useful metrics/traces, readiness, graceful shutdown, resource budgets and an incident checklist. Demonstrate behavior under failure and restarts.
7. **Understand tradeoffs.** Explain scaling limits and costs across processes, threads, replicas, connection pools, databases, queues and containers without asserting universal performance wins.
8. **Continue learning.** Read official API docs, distinguish stable from experimental features and know how to validate version-specific claims.

## Non-goals

- Teaching JavaScript or TypeScript from zero, frontend design or an entire computer-science degree.
- Treating microservices, Kubernetes, cloud vendors, distributed caching or multi-threading as automatic upgrades.
- Selling Platformatic, Fastify, Redis, a queue or a hosting provider as the only correct answer.
- Reproducing a video transcript, marketing page or benchmark result as unquestioned documentation.
- Claiming a toy service is production-ready or secure merely because it passes local tests.
- Covering every Node.js API, database optimization, Linux kernel subsystem or security control exhaustively.
- Introducing Express, Multer or an ORM as the default teaching path; use native HTTP, Fastify and SQL with `pg`.
- Publishing superficial chapters just to maintain a scheduled commit streak.

## Course-wide practical rules

- Every explanation answers **what problem**, **what happens**, **why**, and **what breaks** before adding optional machinery.
- Use a simple support-desk domain consistently. Early small programs stand alone; later chapters reuse prior working code.
- Prefer built-ins and maintained official interfaces. Any dependency needs a reason, an explicit version policy and a link to its source.
- Experiments compare before and after on the same workload/environment with explicit caveats; numbers are observations, not transferable promises.
- Security and reliability are taught where relevant, not only in a final checklist.
- A green test proves only the tested behavior. Cite the command, environment and date; disclose unrun checks.

## Editorial acceptance

A new chapter is complete only when a reader can run it (on its supported environments or with disclosed limitations), explain its key tradeoff, complete the lab, compare a separate solution, and reproduce the documented checks. See [docs/EDITORIAL.md](EDITORIAL.md).

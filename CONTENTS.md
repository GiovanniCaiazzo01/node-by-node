# node-by-node — Learn Node.js, then learn to scale it

Follow the chapters in order, or jump to the part you need. Each has a runnable example, a lab with a checker and a separate solution.

## Who this book is for

Developers who know modern JavaScript and basic TypeScript and want to understand how Node.js works, build backend services and operate them responsibly. No prior Fastify, database or distributed-systems experience is assumed.

## What success looks like

Read the [learning goals](docs/GOALS.md) and the [Support Desk project blueprint](docs/PROJECT.md). By the end, you should be able to explain execution, choose an appropriate concurrency model, build a correct service, diagnose bottlenecks and justify operational decisions with evidence.

## Reading path

Follow Parts I–VI to build your understanding of backend behavior and integrations. Parts VII–VIII teach measurement, diagnosis and scaling. Part IX brings the concepts together through design, measurement and operational exercises. Open each chapter's README, run its example, try its lab, then compare its solution.

## Part I — First steps and a reproducible project

1. **[Node.js and the runtime](chapters/01-nodejs-and-runtime/README.md)** — Distinguish language, engine, runtime and operating system; run the first program.
2. **[Installing Node.js with nvm](chapters/02-installing-nodejs-with-nvm/README.md)** — Use an actively supported LTS line on Linux/macOS and verify the selected executable.
3. **[npm and reproducible projects](chapters/03-npm-and-reproducible-projects/README.md)** — Understand package.json, scripts, dependency scopes, lockfiles, npm install and npm ci.
4. **[Modules and essential TypeScript](chapters/04-modules-and-essential-typescript/README.md)** — Use ESM, understand CommonJS interop, type checks, running code and deliberate builds.
5. **[Processes and configuration](chapters/05-processes-and-configuration/README.md)** — Read environment variables, handle startup errors, exit codes and termination signals.

## Part II — How Node.js actually executes work

6. **[Callbacks and error-first APIs](chapters/06-callbacks-and-error-first-apis/README.md)** — Recognize asynchronous callback contracts, failures and execution order.
7. **[Promises and async/await](chapters/07-promises-and-async-await/README.md)** — Propagate failures, compose asynchronous operations and avoid accidental serialization.
8. **[The event loop and timers](chapters/08-the-event-loop-and-timers/README.md)** — Understand poll/check/timers, non-blocking I/O and scheduling without memorized myths.
9. **[Microtasks, nextTick and starvation](chapters/09-microtasks-nexttick-and-starvation/README.md)** — Compare Promise callbacks, queueMicrotask, nextTick and timers; observe starvation.
10. **[Cancellation and bounded concurrency](chapters/10-cancellation-and-bounded-concurrency/README.md)** — Use AbortSignal, timeouts, Promise combinators and bounded fan-out.
11. **[Paths and filesystem safety](chapters/11-paths-and-filesystem-safety/README.md)** — Use node:path, URL paths, working directories and safe handling of user input.
12. **[Reading and writing files](chapters/12-reading-and-writing-files/README.md)** — Compare sync, callback and Promise APIs, resource cleanup and file failure modes.
13. **[Buffers, bytes and text encoding](chapters/13-buffers-bytes-and-text-encoding/README.md)** — Understand UTF-8, byte length, allocation and binary protocol boundaries.
14. **[EventEmitter and event lifecycles](chapters/14-eventemitter-and-event-lifecycles/README.md)** — Use listeners, once, error events and cleanup without leaks.
15. **[Streams and backpressure](chapters/15-streams-and-backpressure/README.md)** — Build pipelines, handle partial chunks, respect write pressure and cancel safely.
16. **[Cryptography for applications](chapters/16-cryptography-for-applications/README.md)** — Distinguish hashes, HMACs, random identifiers, tokens, encryption and password hashing.
17. **[V8, libuv and the native worker pool](chapters/17-v8-libuv-and-the-native-worker-pool/README.md)** — Locate JavaScript work, operating-system I/O and native thread-pool tasks correctly.
18. **[Worker threads and CPU-bound work](chapters/18-worker-threads-and-cpu-bound-work/README.md)** — Use messages and a bounded pool to parallelize JavaScript computations; measure overhead.
19. **[Child processes and IPC](chapters/19-child-processes-and-ipc/README.md)** — Use spawn/fork, stream process output, handle exit and distinguish process isolation.
20. **[Memory, garbage collection and lifecycle basics](chapters/20-memory-garbage-collection-and-lifecycle-basics/README.md)** — Understand heap versus RSS, references, cleanup and why memory can grow.

## Part III — HTTP without a framework

21. **[HTTP requests and responses](chapters/21-http-requests-and-responses/README.md)** — Understand methods, headers, status codes, content types and response semantics.
22. **[A native HTTP server](chapters/22-a-native-http-server/README.md)** — Run node:http, accept requests and send correct responses.
23. **[URL parsing and routing](chapters/23-url-parsing-and-routing/README.md)** — Handle paths, queries, unknown routes and unsupported methods deliberately.
24. **[Streaming request bodies and JSON limits](chapters/24-streaming-request-bodies-and-json-limits/README.md)** — Read chunks, apply size limits, validate input and handle aborted requests.
25. **[Calling other services with fetch](chapters/25-calling-other-services-with-fetch/README.md)** — Handle HTTP errors, timeouts, cancellation and untrusted upstream responses.
26. **[Sockets, keep-alive and network failure](chapters/26-sockets-keep-alive-and-network-failure/README.md)** — Understand connections, timeout tradeoffs and resource cleanup.
27. **[Trust boundaries and HTTP security](chapters/27-trust-boundaries-and-http-security/README.md)** — Cover parsing limits, security headers, CORS boundaries and malicious inputs.
28. **[Testing the native server](chapters/28-testing-the-native-server/README.md)** — Write repeatable positive and negative tests and a first small load experiment.

## Part IV — PostgreSQL, SQL and data concurrency

29. **[PostgreSQL in a disposable local environment](chapters/29-postgresql-in-a-disposable-local-environment/README.md)** — Use Docker Compose, psql, persistent volumes and repeatable SQL files.
30. **[Relational models and schemas](chapters/30-relational-models-and-schemas/README.md)** — Understand rows, tables, keys, schemas and relationships.
31. **[Types, constraints and NULL](chapters/31-types-constraints-and-null/README.md)** — Use data types, CHECK, UNIQUE, defaults, foreign keys and three-valued logic.
32. **[CRUD and RETURNING](chapters/32-crud-and-returning/README.md)** — Write explicit INSERT, SELECT, UPDATE and DELETE statements safely.
33. **[Filtering and searching](chapters/33-filtering-and-searching/README.md)** — Compose WHERE, AND/OR, LIKE/ILIKE, ranges and NULL-sensitive predicates.
34. **[Ordering and pagination](chapters/34-ordering-and-pagination/README.md)** — Use deterministic ordering; compare offset and cursor-based approaches.
35. **[Relationships and joins](chapters/35-relationships-and-joins/README.md)** — Model one-to-many and many-to-many data; use INNER and LEFT JOIN.
36. **[Aggregates and subqueries](chapters/36-aggregates-and-subqueries/README.md)** — Use grouping, HAVING, FILTER, DISTINCT and subqueries.
37. **[Indexes and EXPLAIN](chapters/37-indexes-and-explain/README.md)** — Compare query plans and costs; test when an index helps and when it does not.
38. **[Transactions, isolation and locking](chapters/38-transactions-isolation-and-locking/README.md)** — Use BEGIN/COMMIT/ROLLBACK and reproduce concurrent update conflicts.
39. **[Connection pools and overload](chapters/39-connection-pools-and-overload/README.md)** — Keep queries bounded, understand pool waits and prevent uncontrolled contention.
40. **[Schema migrations and recovery](chapters/40-schema-migrations-and-recovery/README.md)** — Introduce versioned migrations, safe rollout and reversible or recoverable change.

## Part V — Build the support-desk API with Fastify

41. **[Fastify's request/reply model](chapters/41-fastifys-request-reply-model/README.md)** — Learn routes, request/reply and the framework's architectural model.
42. **[Plugins, encapsulation and dependencies](chapters/42-plugins-encapsulation-and-dependencies/README.md)** — Structure modules and dependency injection instead of global singletons.
43. **[Runtime schemas and TypeScript boundaries](chapters/43-runtime-schemas-and-typescript-boundaries/README.md)** — Validate and serialize inputs/outputs; do not confuse types with runtime checks.
44. **[Hooks, errors, not-found and CORS](chapters/44-hooks-errors-not-found-and-cors/README.md)** — Use lifecycle hooks, errors and cross-origin policies appropriately.
45. **[Configuration, startup and graceful shutdown](chapters/45-configuration-startup-and-graceful-shutdown/README.md)** — Validate configuration, expose health checks and close resources correctly.
46. **[Layers without unnecessary abstraction](chapters/46-layers-without-unnecessary-abstraction/README.md)** — Separate transport, business rules and SQL only where responsibilities warrant it.
47. **[PostgreSQL integration in Fastify](chapters/47-postgresql-integration-in-fastify/README.md)** — Use pg pools, parameterized SQL, migrations and connection-scoped transactions.
48. **[Registration and password security](chapters/48-registration-and-password-security/README.md)** — Implement user registration, password hashing and concurrent uniqueness.
49. **[Login, sessions and tokens](chapters/49-login-sessions-and-tokens/README.md)** — Compare session-based and JWT authentication, expiry and revocation limitations.
50. **[Authorization and resource ownership](chapters/50-authorization-and-resource-ownership/README.md)** — Protect per-user operations and administrative actions in queries and handlers.
51. **[Support-desk CRUD](chapters/51-support-desk-crud/README.md)** — Implement tickets/tasks with validation and ownership rules.
52. **[Administrative workflows](chapters/52-administrative-workflows/README.md)** — Implement global search, filters, pagination and status updates.
53. **[OpenAPI and contract-first thinking](chapters/53-openapi-and-contract-first-thinking/README.md)** — Generate and inspect an API description, and evaluate typed-client generation.
54. **[Integration and negative-case tests](chapters/54-integration-and-negative-case-tests/README.md)** — Use node:test, Fastify inject and a disposable database to test failures.
55. **[Security review and CI gates](chapters/55-security-review-and-ci-gates/README.md)** — Check dependencies, untrusted input, secrets, auth bypasses and repeatable tests.

## Part VI — Redis, background work and integration failures

56. **[Redis data structures and clients](chapters/56-redis-data-structures-and-clients/README.md)** — Connect safely and use types, TTL and persistence deliberately.
57. **[Cache-aside and invalidation](chapters/57-cache-aside-and-invalidation/README.md)** — Measure hit/miss; study stale values, race conditions and unavailable Redis.
58. **[Rate limiting and identity](chapters/58-rate-limiting-and-identity/README.md)** — Use atomic counters, trusted proxy configuration and appropriate 429 responses.
59. **[Pub/Sub and delivery guarantees](chapters/59-pubsub-and-delivery-guarantees/README.md)** — Show why ephemeral messages are not durable jobs.
60. **[BullMQ and durable job queues](chapters/60-bullmq-and-durable-job-queues/README.md)** — Enqueue work, consume it in a separate process and observe retries.
61. **[Retries, idempotency and dead letters](chapters/61-retries-idempotency-and-dead-letters/README.md)** — Handle backoff, duplicate delivery, exhausted attempts and poison jobs.
62. **[The dual-write problem and outbox](chapters/62-the-dual-write-problem-and-outbox/README.md)** — Persist intent and recover when DB writes and queue/storage changes diverge.
63. **[Multipart uploads and streaming safety](chapters/63-multipart-uploads-and-streaming-safety/README.md)** — Limit files and fields, verify actual content and avoid memory amplification.
64. **[Object storage via Cloudinary](chapters/64-object-storage-via-cloudinary/README.md)** — Store provider IDs and SQL metadata; handle partial failures and cleanup.
65. **[Google sign-in with OpenID Connect](chapters/65-google-sign-in-with-openid-connect/README.md)** — Distinguish tokens, protect code flows and define explicit account-linking policy.
66. **[Failure-recovery integration lab](chapters/66-failure-recovery-integration-lab/README.md)** — Reproduce a broken dependency, worker crash and retry without lost intent.

## Part VII — Measure, diagnose and observe

67. **[Performance experiments and baselines](chapters/67-performance-experiments-and-baselines/README.md)** — Define a workload, warm-up, controlled environment and comparable measurements.
68. **[Node.js event-loop metrics](chapters/68-nodejs-event-loop-metrics/README.md)** — Read event-loop delay/utilization and distinguish them from CPU percentages.
69. **[CPU profiling and flame graphs](chapters/69-cpu-profiling-and-flame-graphs/README.md)** — Locate blocking synchronous work before optimizing it.
70. **[Heap, GC and memory leaks](chapters/70-heap-gc-and-memory-leaks/README.md)** — Inspect memory growth, heap snapshots, RSS and leak hypotheses.
71. **[Structured logs and request correlation](chapters/71-structured-logs-and-request-correlation/README.md)** — Use Pino, request IDs and AsyncLocalStorage where justified.
72. **[Metrics and distributed tracing](chapters/72-metrics-and-distributed-tracing/README.md)** — Understand spans, propagation, OpenTelemetry fundamentals and cardinality.
73. **[Latency, throughput and service objectives](chapters/73-latency-throughput-and-service-objectives/README.md)** — Interpret p50/p95/p99, saturation, errors, SLIs and basic SLOs.
74. **[Dependency and pool bottlenecks](chapters/74-dependency-and-pool-bottlenecks/README.md)** — Diagnose database, Redis, outbound HTTP, queue depth and backpressure.
75. **[Performance debugging laboratory](chapters/75-performance-debugging-laboratory/README.md)** — Find a real bottleneck, implement one change and present before/after evidence.

## Part VIII — Scale safely and operate Node.js

76. **[Scaling decisions: threads, processes or replicas](chapters/76-scaling-decisions-threads-processes-or-replicas/README.md)** — Compare isolation, shared memory, per-core use, cost and failure behavior.
77. **[Cluster in practice](chapters/77-cluster-in-practice/README.md)** — Run multiple server processes, distribute connections and test worker restarts.
78. **[Replicas and load balancing](chapters/78-replicas-and-load-balancing/README.md)** — Use a reverse proxy; understand readiness, traffic distribution and deployment topology.
79. **[Stateless request handling](chapters/79-stateless-request-handling/README.md)** — Remove in-memory session assumptions; reason about shared state and consistency.
80. **[A bounded CPU worker service](chapters/80-a-bounded-cpu-worker-service/README.md)** — Apply worker pools to CPU work under request load; measure overhead and queuing.
81. **[Scaling queue consumers](chapters/81-scaling-queue-consumers/README.md)** — Control job concurrency, idempotency, retry storms and downstream pressure.
82. **[Containers and runtime resource limits](chapters/82-containers-and-runtime-resource-limits/README.md)** — Understand CPU quotas, memory limits, signals and effective parallelism.
83. **[Rolling deploys, shutdown and health](chapters/83-rolling-deploys-shutdown-and-health/README.md)** — Drain work, close connections and test readiness/liveness during replacement.
84. **[Overload protection and fault injection](chapters/84-overload-protection-and-fault-injection/README.md)** — Use timeouts, circuit-breaking concepts, admission limits and controlled failures.
85. **[Platformatic Watt as an optional comparison](chapters/85-platformatic-watt-as-an-optional-comparison/README.md)** — Evaluate Platformatic against native processes and workers using measured tradeoffs.

## Part IX — The measured production capstone

86. **[Design the final support desk](chapters/86-design-the-final-support-desk/README.md)** — Describe user journeys, risks, failure budgets, data flow and test plan.
87. **[Make and measure an improvement](chapters/87-make-and-measure-an-improvement/README.md)** — Run baseline/load tests, address the bottleneck and quantify the result.
88. **[Production runbook and final review](chapters/88-production-runbook-and-final-review/README.md)** — Document deployment, alerts, recovery and the limits of the solution.

## Course-wide requirements

The course uses native HTTP before Fastify, explicit SQL with pg, and the same Support Desk domain throughout. Examples use small, runnable steps; labs include separate solutions and reproducible checks. Optional infrastructure and management tools do not replace understanding the underlying runtime. See the [editorial guide](docs/EDITORIAL.md) for the chapter standard.

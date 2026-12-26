# The project we build — Support Desk API

**Status:** the [local capstone](../capstone/README.md) implements accounts, sessions, tickets and durable notification recovery. The targets below also cover performance and operations. Each lesson introduces its prerequisites before the capstone reuses them.

## What it is

A small but realistic **backend for handling support tickets**, used as one continuous example from basic Node.js to performance and operations. It answers a practical question: *how do we design, test and scale a service without losing correctness when requests, people, dependencies and load increase?*

There is **no frontend product to build**. A student interacts with the API using an HTTP client, scripts and automated tests. The goal is transferable backend engineering knowledge, not a particular UI or framework.

## Core domain

- A **user** can register, authenticate, open a ticket, list their own tickets, view details and edit or delete permitted information.
- A **ticket** has a unique ID, owner, title, description, status and timestamps. Start with simple fields; introduce any additional fields only with an explicit chapter requirement.
- An **administrator** may inspect all tickets, search/filter/paginate them and update their status. Initial teaching statuses: `open`, `in_progress`, `resolved`.
- Authorization is enforced on the server, including in database access. The client cannot gain ownership merely by sending a user ID.
- Request and response shapes are documented and validated; errors have predictable meaning.

**Decisions to make when relevant:** precise auth mechanism and revocation model, field-level permissions, archival/deletion policy, banner data model, migrations and external identity linking. Do not silently lock them in before the corresponding lessons.

## Incremental implementation

| Stage | What the learner builds | The lesson behind it |
| --- | --- | --- |
| Foundations | Tiny CLI programs that inspect runtime behavior and read/write local data | Language vs runtime, files, asynchronous work, scheduling and streams |
| HTTP basics | A small native `node:http` API with explicit parsing, limits and tests | HTTP correctness, cancellation, errors and resource safety |
| Data model | Repeatable SQL scripts and local PostgreSQL environment | Constraints, joins, transactions, isolation, indexes and connection limits |
| Application | Fastify support-desk REST API using SQL through `pg` | Routing, validation, plugins, authentication, authorization and tests |
| Integrations | Redis cache/rate limiting, BullMQ queue and a separate job consumer | Cache consistency, retry, idempotency, backpressure and durable intent |
| Optional external integrations | Object-storage/banner workflow and Google OIDC login | External-provider failures, credentials, identity and partial success |
| Performance | Controlled load scripts, event-loop/CPU/memory diagnosis and metrics | Baselines, bottlenecks, latency percentiles, tracing and log correlation |
| Scale and operations | Comparative experiments with a worker-thread pool, `cluster`, independent replicas and load balancing | CPU parallelism vs process isolation, pool sizing, statelessness, rollout and graceful shutdown |
| Capstone | A tested final API with load-test results, failure drills and a runbook | Evidence-based engineering decisions and explicit remaining limitations |

The worker-thread chapter should use a **genuinely CPU-bound, isolated workload**; it is not necessary to invent a CPU-heavy business feature in the support-desk API. Demonstrate its cost and benefit relative to simpler approaches.

Likewise, cluster and replica demos are **comparisons**, not mandatory production components. The finished reference implementation should choose a topology justified by the measured workload instead of stacking every possible scaling tool.

## Deliverables the learner should find

1. Clear, short English lessons and executable examples in chapter directories.
2. Lab assignments with explicit criteria, separate reference solutions and checks.
3. An evolving support-desk backend implementation with configuration and database setup documented when introduced.
4. Automated positive and negative HTTP tests and selected integration/failure tests.
5. Reproducible load-test instructions, actual measurements and notes on the test environment; **no fabricated performance claims**.
6. Logs, metrics/traces appropriate to the course, a sample operational checklist and an explanation of the tradeoffs in the final architecture.

The course may use local Docker Compose and optional provider accounts where the topic requires them; **core progression must not depend on purchasing a cloud service**. Cloud integrations should make prerequisites and substitute learning paths explicit.

## Explicit boundaries

- No required frontend dashboard.
- No promise that applying worker threads, cluster, Kubernetes, microservices or Platformatic makes an application faster.
- No automatic claim of production-readiness or blanket security certification.
- No copied course material. AI drafted most lessons, as the [README](../README.md#how-this-book-was-made) explains, so claims need sources and code needs tests.
- Tooling exists to illuminate behavior. The final product is **understanding how Node.js behaves under real constraints**, with the source code as evidence.

See [the chapter index](../CONTENTS.md), [learning outcomes](GOALS.md), [editorial rules](EDITORIAL.md) and [project state](README.md).

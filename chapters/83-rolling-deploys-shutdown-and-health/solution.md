# Explained solution — close the admission gate before the listener

The [reference implementation](./solution.mjs) exports `routeDecision()` from [policy.mjs](./policy.mjs), the same policy called by the real replica. Compare it only after completing the lab.

There are **two separate choices**. Readiness tells the balancer whether it should select a replica. Admission tells the replica what to do when a request still arrives. A balancer may have stale health data, and a client may already have a connection open. Changing readiness alone is not sufficient.

The solution makes readiness 503 **and** refuses fresh ticket work as soon as the phase becomes `draining`. Liveness stays 200 while the HTTP server is alive, because draining is not a crash. The already-started held ticket is not sent through admission again; it is allowed to finish during the drain budget.

The starter changes readiness but returns `{ status: 200, admit: true }` for tickets in both phases. The checker catches precisely `draining/ticket`. Unrecognized states are rejected rather than accidentally granting access. In a production handler, admission must also be designed together with transaction boundaries, request cancellation and authorization.

This does **not** eliminate a race between service discovery, network connections and process exit. A bounded shutdown can still interrupt a request. That is why retryable work needs the idempotency and recovery techniques from [Chapter 61](../61-retries-idempotency-and-dead-letters/README.md) and [Chapter 62](../62-the-dual-write-problem-and-outbox/README.md).

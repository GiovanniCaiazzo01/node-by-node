# Explained solution — the smallest useful boundaries

[solution.mjs](./solution.mjs) is the executable reference. It builds a Fastify app, creates one service using the injected repository, and registers exactly one route. There are no controller classes, global singletons or framework-independent HTTP response wrappers.

**Policy:** [policy.mjs](./policy.mjs) states the allowed status transitions as a small table. That rule can be tested without Fastify or persistence. A future CLI worker could call the same service without inventing a second transition policy.

**Service:** [service.mjs](./service.mjs) checks its own inputs, loads the current record and returns a result kind. The service does not translate a missing ticket into an HTTP 404. After a permitted transition, it requests `compareAndSetStatus(id, oldStatus, newStatus)` rather than an unconditional write. If the conditional update fails, it reports a conflict. This is important when another operation changes a ticket between reading and updating it.

**Repository:** [memory-repository.mjs](./memory-repository.mjs) copies rows on reads/writes so callers cannot mutate its `Map` behind its back. A new `makeMemoryRepository()` makes new state for each app. In this in-memory example the comparison and assignment are synchronous; when replaced with SQL, the database must enforce the condition atomically. The repository contract is two methods, because that is all the service uses.

**HTTP:** the route in `solution.mjs` validates path/body shapes, converts the ID once and asks the service to change status. It maps `updated`, `invalid_input`, `not_found` and `conflict` to `200`, `400`, `404` and `409`, respectively. The success body contains only public fields. The HTTP checker verifies the mapping; the offline tests verify the policy and service on their own.

The [unsafe candidate](./unsafe-route-policy.mjs) updates a row directly from the handler without checking the workflow. The first HTTP test attempts `open -> resolved` and must receive 409; this candidate instead returns success. Thus a happy-path route test would not be enough. The [starter](./starter.mjs) has no route, so it fails with a 404 instead.

A small service/repository split earns its place because it isolates responsibilities that change for different reasons. A project without that pressure does not need the same number of layers.

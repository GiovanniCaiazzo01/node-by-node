# Lab — keep the workflow outside the route

Work in a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. It must export `buildApp({ repository })` and return a new Fastify instance on every call. You may import the already-written [service](./service.mjs), [policy](./policy.mjs) and [memory repository](./memory-repository.mjs); do not rewrite their rules in the handler.

Your task is to implement `PATCH /tickets/:id/status`:

1. Use a complete Fastify v5 JSON Schema to check the positive decimal `id` path segment and a body containing a valid `status` string (`open`, `in_progress`, `resolved`). Disable Ajv coercion so the handler knows which types were received. The service still checks safe integer boundaries.
2. Call `createTicketService(repository).changeStatus(...)`. Supply `makeMemoryRepository()` as the default only when the caller did not inject a repository.
3. Map service results to HTTP statuses `200`, `400`, `404` and `409`. The success body includes only `{ id, title, status }`, not any additional internal fields.
4. Preserve the rule `open -> in_progress -> resolved`. A skipped, repeated or backward step returns 409 **without changing the stored ticket**.
5. Do not introduce global shared ticket state. Two independently created apps must not change each other's tickets.

Run from this directory on Node.js 22+:

```sh
node --test service.test.mjs
npm ci
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
```

The unchanged starter should fail because the route is absent. After completing it, the checker should pass; compare it with `node check.mjs solution.mjs`. `node check.mjs unsafe-route-policy.mjs` must fail because it allows an `open` ticket to jump straight to `resolved`—a module import or npm failure does not count.

Reflect: which file would you change if the business allowed reopening tickets? Which file would you change to store tickets in PostgreSQL instead of memory? Why is a conditional write needed even when a service checked the previous status?

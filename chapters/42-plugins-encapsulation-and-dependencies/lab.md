# Lab — Keep ticket dependencies inside a route group

Implement `buildApp({ repository })` in a copy of [starter.mjs](./starter.mjs) named `answer.mjs` before opening the [solution](./solution.mjs). Use Fastify plugins, not a flat list of root routes.

The provided [repository](./repository.mjs) supports `forOwner(ownerId)` and `countOpen()`. The checker supplies an **alternative repository** so your implementation must actually use the injected dependency. The owner ID is fixed at 1 because there is no login yet.

## Tasks

1. Keep `GET /health` at the root. It returns `{ "ok": true }`.
2. Register a `/desk` plugin that decorates **its own context**, not the root app, with the injected repository named `ticketRepository`.
3. Inside `/desk`, register a `/customer` child. Decorate **only this child** with `customerLabel: 'owner-1-training'`. Its `GET /tickets` route returns `{ label: 'owner-1-training', tickets: repository.forOwner(1) }`.
4. Register a sibling `/staff` child. Its `GET /summary` returns `{ openTickets: repository.countOpen(), seesCustomerLabel: false }`. Compute the boolean with `staff.hasDecorator('customerLabel')`, not a hardcoded value.
5. Make `buildApp()` return a fresh Fastify instance on each call, using `makeTicketRepository()` as the default dependency. There must be no `/customer/tickets` or `/staff/summary` route outside `/desk`.

## Check

From this chapter directory, after installing dependencies:

```sh
npm test
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
npm run test:unsafe
```

The reference passes. Your answer passes **after** you implement the tasks. The intentionally incorrect candidate fails because its root can see `ticketRepository`, even though its route results look correct. The checker also verifies the URL prefixes, `404` for unknown paths, a new app's independent injected repository, and that the staff sibling cannot see the customer-only label.

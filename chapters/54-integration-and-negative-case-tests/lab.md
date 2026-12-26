# Lab — Test a refusal and its side effects

The starter in [starter.test.mjs](./starter.test.mjs) already checks that Alice can read ticket 10. Your task is to add **four independent tests** with `node:test` and `node:assert/strict`. Call `makeDesk()` inside each test, not once at module scope.

1. Bob tries to read, edit and delete ticket 10. Expect `not_found` for every action and prove the repository's snapshot is unchanged.
2. Alice tries to create a ticket with `ownerId: 2` inside the input. Expect `invalid`, and prove no new ticket was inserted. Explain why the caller must not choose ownership.
3. Alice tries an administrative status change. Expect `forbidden` and prove the status is still `open`.
4. An administrator changes ticket 10 from `open` to `in_progress`, then repeats the same change with `expectedStatus: 'open'`. Expect `ok` followed by `conflict`. Check the final status by calling `getTicket` as Alice, **not** by trusting the conflict response alone.

Use the actual service exports from [Chapter 51](../51-support-desk-crud/service.mjs) and [Chapter 52](../52-administrative-workflows/admin.mjs). Your tests must not add delays, connect to a database or start an HTTP server. Keep each case small enough that a failing assertion identifies the broken promise.

Run:

```sh
node --test starter.test.mjs
node --test integration.test.mjs
```

After writing your own tests, inspect [solution.md](./solution.md) and the reference tests. What else would you need to test before claiming the same protections for Fastify and PostgreSQL?

## Extension — Verify the real HTTP and database boundary

After completing the offline lab, use the disposable Chapter 29 database and the [HTTP checker](./check-http.mjs). Your additional tasks are:

1. Run `npm test` twice from this directory with the settings in [the lesson](./README.md). Both runs must print `PASS`. What does the second run tell you that the first cannot?
2. Explain why the 404 for a cross-owner PATCH is not enough. Find the assertion that compares the ticket rows before and after denied requests.
3. Find the two concurrent administrator PATCH requests. Explain why `WHERE id = $1 AND status = $2` matters and why the response pair must be one 200 and one 409.
4. Confirm `desk_ch54_lab` is absent after each run. Explain why a transaction opened by a different pool client would not safely roll back the HTTP requests.

The [solution](./solution.md) explains the design. You should be able to identify both the successful cross-service action and a rejected request that leaves the rows unchanged.

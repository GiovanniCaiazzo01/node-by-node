# Lab — Build a safe administrator queue

An administrator must see tickets belonging to both Alice and Bob, find a ticket by text, and change its state without overwriting another administrator's decision. Start by copying [starter.mjs](./starter.mjs) to `my-queue.mjs`. Keep the service in [admin.mjs](./admin.mjs) and the checker unchanged; implement only the repository interface.

Export `createRepository(seed = [])`, returning three methods:

1. `search({ status, q, after, limit })` returns `{ rows, hasMore }`. Apply the optional filters together. Search `q` as a case-insensitive **literal substring** of title or description; sort matches by numeric ID ascending. Return at most `limit` copies, setting `hasMore` only if a further matching ticket exists. Do not modify or expose references to the original seed.
2. `changeIfStatus(id, expectedStatus, nextStatus)` returns a copy of the updated ticket **only** if its current state is exactly `expectedStatus`, otherwise `null` without changing the ticket. The service has already checked allowed transitions and admin permission; the repository must still enforce the expected old status at the same moment it writes.
3. `snapshot()` returns copied rows for offline inspection. Do not expose this method through an HTTP route.

The seed records have numeric `id` and `ownerId`, plus `title`, `description`, `status` and possibly `internalNote`.

From this directory:

```sh
node check.mjs my-queue.mjs
node check.mjs unsafe-stale-write.mjs
node --test admin.test.mjs
```

The first command must print the PASS marker and exit 0. The deliberately broken candidate must exit 1 **because the second stale update was accepted**. The Node unit tests cover the reference and service behavior, not your candidate.

Before opening the solution, explain why pagination must order by a unique key, why `100%` should match those literal characters, and why reading a status before an unrestricted write is unsafe. Then write the parameterized `UPDATE` statement that would do the same job in PostgreSQL.

## Integration extension — Authenticated administrator routes

After the dependency-free lab, study [routes.mjs](./routes.mjs), [sql.mjs](./sql.mjs), and the [HTTP checker](./check-http.mjs). On the disposable Chapter 29 database, implement an equivalent adapter or improve the provided one without changing `admin.mjs`. The repository must fetch account roles from the stored session digest, apply status/search/ID filters with bound query parameters, escape literal search wildcards, fetch at most `limit + 1` rows, and perform one conditional status `UPDATE`.

Use `npm run test:offline` before the real `npm test`. Compare the two administrators' competing PATCH requests: exactly one may return 200 and the other must return 409. Verify a normal user's GET returns 403 even with a fake `x-user-role: admin` header. An expired session must get 401. Search for `%`, `_` and `!` as literal characters, and verify that response data omits `internal_note`. Observe the database after denied updates; the ticket must be unchanged. The [separate solution](./solution.md) explains how the original service and the SQL adapter divide responsibility.

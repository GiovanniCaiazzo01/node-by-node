# Explained solution — Filter, page, then update conditionally

The working [memory.mjs](./memory.mjs) stores **copies** of seed rows in a private `Map`. Its `search()` method does four jobs in order: filter by `after` ID, optional status and optional literal search text; sort by ID; take `limit + 1` matches; return at most `limit` copied rows plus `hasMore`. Taking one extra row avoids needing a separate total-count query just to tell the caller whether another page exists.

The service in [admin.mjs](./admin.mjs) turns that boolean into `nextAfter`, the final ID in the current page. It checks the caller's trusted role, rejects unexpected filter keys and bounds `limit` to 20 **before** touching the repository. The response maps the repository's full records to public fields so `internalNote` is not disclosed. This is useful data minimization, but it does not replace a permission check.

`changeIfStatus()` uses a single lookup and check before modifying the in-memory row. If the status is no longer what the caller expected, the function returns `null` without mutation. Our in-memory synchronous critical section has no `await` between the check and assignment. A PostgreSQL implementation must put the same expected-state condition inside the `UPDATE` statement. A separate database `SELECT` and an unconditional `UPDATE` would leave a race.

The service permits only `open → in_progress → resolved`. It treats a stale or missing row as `conflict`. The broken [candidate](./unsafe-stale-write.mjs) reads the latest status just before calling the safe adapter. It has discarded the expected state supplied by the administrator, so the checker rejects it on its second update.

Run `node example.mjs`, `node --test admin.test.mjs` and `node check.mjs memory.mjs`. To test your own implementation, run `node check.mjs my-queue.mjs` from the chapter directory.

## Integration extension — Why these SQL and HTTP boundaries matter

[sql.mjs](./sql.mjs) fulfills the existing service contract; it does not decide who is an administrator. The [routes](./routes.mjs) check bearer tokens with Chapter 49's `currentUser()` in an `onRequest` hook, before the body is parsed. Its SQL session lookup joins the account table **for each request**, so downgrading an administrator's role takes effect on their next request even while the token is still valid. The hook then uses Chapter 50's `trustedPrincipal()`; a claimed role from HTTP is never used.

The query converts a validated text term into an `ILIKE` pattern with `!` escaping. Parameter binding alone does not mean `%` is literal inside `LIKE`; escaping the pattern is a second, separate requirement. `ORDER BY id ASC` and `id > after` keep the pages in a stable order without a total count.

The `changeIfStatus()` query has both `id` and `expectedStatus` inside **one** SQL `UPDATE`. If the affected-row result is empty, the service returns `conflict`. Two racing requests cannot both update a row that still has the single expected old status under this statement. The [broken candidate](./unsafe-no-stale.mjs) omits that condition. It still authenticates the caller and checks the transition in JavaScript, and it still accepts both updates. That is why the checker sends two competing updates to real PostgreSQL.

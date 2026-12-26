# Explained solution: do not confuse a cache failure with a database rollback

Compare your solution with [solution.mjs](./solution.mjs) only after you try the lab. The central decision is **where to place the invalidation**.

The function first checks the trusted principal and validates the ticket ID and trimmed title. In the real API, session verification and the Chapter 51 request schemas do this before the function is called.

Next, `editOwned` targets only the current owner's row. Its `null` result means nothing was updated, so the function returns `not_found` without deleting any cache entry. Only after receiving the updated row does the solution compute `cacheKey(principal.id, id, namespace)` and call `del`.

A missing cache key is not an invalidation failure. Redis `DEL` returns a count of removed keys; deleting an absent key returns zero, but the old cached value is already absent. This is why the solution treats a resolved `del` as successful rather than requiring a return value of one.

If `del` throws, the function returns `cacheInvalidated: false` along with the successful database result. The caller then knows that readers may see the old title until the entry expires. A real backend would log this, and might retry the deletion or bypass the cache for that ticket. Deleting the same key twice is harmless, so a retry is safe.

Run:

```sh
node check.mjs solution.mjs
node check.mjs starter.mjs
```

The first should pass; the starter should fail on missing invalidation. To repeat the check on real Redis, use `node check-redis.mjs solution.mjs`. Finally, revisit the delayed-read test in `ticket-cache.test.mjs`: even the correct delete-after-write order can be defeated by an earlier read that populates a cache entry late. If readers must never see old data, use a version check or an uncached read.

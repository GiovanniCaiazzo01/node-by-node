# 57. Cache-aside and invalidation

A support-desk user opens the same ticket several times. Must the application ask PostgreSQL for that ticket on every view? A temporary copy could avoid repeated reads. But what happens when the title changes while someone is still reading the old copy?

This chapter teaches **cache-aside**: read the cache first, read the primary database on a miss, then place a temporary copy in the cache. The primary database remains authoritative. We will see when this saves database reads, when it serves old data, and why deleting a key after a write helps without solving every race.

[Chapter 56](../56-redis-data-structures-and-clients/README.md) introduced Redis keys, strings and expiration. We start with a small in-memory adapter that imitates `GET`, `SET` with expiry and `DEL`, so the failure cases run without a server. Section 57.6 replaces it with real Redis.

## 57.1 Follow one ticket read

Imagine ticket 12 belongs to user 7. A *cache hit* means the temporary copy was found. A *miss* means it was absent or expired.

```text
First read:   cache miss -> repository findOwned(12, 7) -> cache copy -> response
Second read:  cache hit  ----------------------------------> response
After update: repository editOwned(...) -> delete matching cache key
Next read:    cache miss -> repository with new title --------> response
```

The key includes the ticket's owner: `desk:ch57:example:owner:7:ticket:12`. The server must obtain that owner ID from a verified session, never from the browser. If other roles can edit the ticket too, their updates must delete the *owner's* key, not a key built from the editor's ID.

A cache hit skips the database ownership query. If the user loses access to the ticket, the cached copy stays readable until it is deleted or expires. Do not cache data this way when revocation must take effect immediately.

Only `id`, `title`, `description` and `status` enter the cached JSON. The repository's `ownerId` and `internalNote` are left out. We also do not cache absent tickets, because a cached "not found" can hide a record created a moment later.

## 57.2 Run and inspect the tiny example

From this directory, with Node.js 22 or newer and no packages installed:

```sh
node example.mjs
node --test ticket-cache.test.mjs
```

[ticket-cache.mjs](./ticket-cache.mjs) contains the cache-aside reader. [ticket-store.mjs](./ticket-store.mjs) stands in for the owner-scoped PostgreSQL query. [memory-cache.mjs](./memory-cache.mjs) stores expiring strings in a JavaScript `Map`, so unlike Redis it is not shared between processes.

```text
database
cache
Login issue
Login fixed
{"hits":2,"misses":2,"dbReads":2,"cacheErrors":0}
```

The third line is stale: the example changes the database, then reads the old title from the cache. `DEL` removes that key, and the next read loads the new title. The last line counts operations; it says nothing about speed. A cache adds network calls, memory use and another service to operate, so measure your workload before adding one.

The reader puts a 30-second TTL on each copy. The test advances a fake clock instead of sleeping. A TTL limits how long that entry lives, not how old its data already was when the entry was written.

## 57.3 A failed cache is not a failed database

If a cache `GET` fails, the reader tries the repository. If `SET` fails after the repository returned a ticket, the reader still returns that ticket. If PostgreSQL itself fails, the error propagates; an empty successful response would hide the outage.

This fallback depends on the cache failing *quickly*. By default, node-redis queues commands while it reconnects, so during an outage a `GET` can wait instead of rejecting. For an optional cache, set `disableOfflineQueue: true` or put a short timeout around the call. Expect the database to receive the full read load while Redis is down.

Invalidation on writes is different. The order should be:

1. Complete the authorized database update.
2. Delete the matching cache key.
3. Report whether invalidation succeeded.

Deleting before the update lets another reader refill the cache with the old value. If the update succeeds but `DEL` fails, the write is already committed, so do not report a rollback or invite a blind retry. The lab returns `cacheInvalidated: false`. A real service would log that failure, perhaps retry the delete, and rely on the TTL to limit how long readers see the old value.

## 57.4 The race a successful delete cannot prevent

Consider a reader and a writer that overlap:

```mermaid
sequenceDiagram
  participant A as Reader A
  participant C as Cache
  participant D as Database
  participant B as Writer B
  A->>C: GET (miss)
  A->>D: SELECT, returns old title
  B->>D: UPDATE to new title
  B->>C: DEL key
  A->>C: SET old title
  Note over C: Stale until the TTL ends
```

The update and the deletion both succeeded, yet the late reader restored stale data. The test named `a delayed miss can repopulate a stale value after successful invalidation` reproduces this order with a promise that holds Reader A back, so it does not depend on timing.

The TTL eventually removes the late entry. If that is not good enough, you can store a row version and refuse to overwrite a newer one, or leave the strict path uncached. Each option has its own cost. `DEL` alone cannot act as a transaction across Redis and PostgreSQL.

A second problem is the *stampede*: many simultaneous misses for one popular key cause many identical database reads. A common fix, called *single-flight*, lets the first caller load the value while the others wait for its result. This reader does not include it.

## 57.5 Your lab: invalidate after an authorized update

Use [lab.md](./lab.md) to finish [starter.mjs](./starter.mjs), exporting `updateTitle`. It must update the owner's ticket, then delete the corresponding key. A denied update must leave every cache entry alone.

```sh
node check.mjs starter.mjs
node check.mjs solution.mjs
```

The starter should fail at the successful-write invalidation check, and the solution should pass. The checker also makes a cache deletion fail after a successful update. Compare your work with [solution.mjs](./solution.mjs) and the reasoning in [solution.md](./solution.md).

## 57.6 Replace the memory adapter with a real Redis client

The reader only needs `get`, `set` and `del`. We can keep it unchanged and pass in [redis-cache.mjs](./redis-cache.mjs), which sends real Redis commands. The ticket store is still the in-memory stand-in, so this exercise covers the cache and not PostgreSQL.

A Redis string holds the ticket as JSON. The adapter turns `set(key, value, 30)` into `client.set(key, value, { EX: 30 })`, which sets the value and its expiry in one command. `GET` returns the string or `null`. `DEL` returns the number of keys removed; zero means the key was already gone, which is fine.

Start or reuse the [Chapter 56 Redis server](../56-redis-data-structures-and-clients/compose.yaml). If you are starting it fresh, port `127.0.0.1:16379` must be free. From this chapter's directory:

```sh
docker compose -p node-by-node-ch56 -f ../56-redis-data-structures-and-clients/compose.yaml up -d --wait --wait-timeout 45
npm ci
npm run test:offline
node check-redis.mjs solution.mjs
node check-redis.mjs starter.mjs   # expected exit 1
```

After completing the lab, check your own copy with `node check-redis.mjs ./my-update.mjs`.

The checker confirms that the second read comes from Redis, that the stored JSON omits `internalNote`, and that the TTL is between 1 and 30 seconds. It then tries a denied edit and an authorized one. The starter must fail at `successful write must invalidate Redis`. A missing dependency or stopped server exits 2 instead.

Every run uses a random namespace and deletes only its own two keys. The client accepts only `redis://127.0.0.1:16379`. Keep the server running for Chapter 58, or stop it with the [Chapter 56 cleanup command](../56-redis-data-structures-and-clients/README.md#566-stop-the-disposable-redis-instance).

**Recap:** scope cache keys to the owner, expire the copies, and invalidate after the write commits. Then assume a concurrent read can still refill an old value, and choose a TTL you can live with when it does.

[Previous chapter](../56-redis-data-structures-and-clients/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../58-rate-limiting-and-identity/README.md)

## Further reading

- [Cache-aside with node-redis](https://redis.io/docs/latest/develop/use-cases/cache-aside/nodejs/): the same pattern in Redis's own guide.
- [Redis SET](https://redis.io/docs/latest/commands/set/) and [DEL](https://redis.io/docs/latest/commands/del/): options and return values.
- [node-redis client configuration](https://github.com/redis/node-redis/blob/master/docs/client-configuration.md): `disableOfflineQueue`, timeouts and reconnection.

[Verification record](../../docs/verification/57-cache-aside-and-invalidation.md)

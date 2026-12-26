# Lab: update a ticket without leaving an old cached title

A user changed the title of ticket 12 in the primary store, but the next read still shows the old title. Your job is to add **invalidation after a successful authorized update**.

Copy `starter.mjs` to `my-update.mjs`. Export the existing async `updateTitle({ repository, cache, namespace, principal, id, title })` function. You may import `cacheKey` from `ticket-cache.mjs`. The `principal` comes from a verified session boundary.

Your function should:

- Reject a missing or malformed principal and invalid ticket/title input before attempting an edit or cache deletion.
- Use `repository.editOwned(id, principal.id, { title })` as the authoritative, owner-scoped update. Return `{ kind: 'not_found' }` if it returns `null`.
- **Only after** a successful update, call `cache.del(cacheKey(principal.id, id, namespace))`. Do not clear another owner's key, all keys, or the entire cache.
- Return `{ kind: 'ok', ticket: { id, title }, cacheInvalidated: true }` when deletion succeeds (deleting an already absent key is still a successful invalidation attempt).
- If deletion throws, return `{ kind: 'ok', ticket: { id, title }, cacheInvalidated: false }`; the database change has already taken place. Do not report success for the cache or try to undo the database change.

From this chapter directory, create the copy if needed, then check it after editing.

```sh
test -e my-update.mjs || cp starter.mjs my-update.mjs
node --test ticket-cache.test.mjs
node check.mjs starter.mjs  # expected failure
node check.mjs ./my-update.mjs
```

The checker warms the owner's cache and observes the order of the write and deletion. The following read should see the new title. It also checks that denied and invalid updates keep existing cache entries, and exercises deletion of an absent key and a deletion error. Your finished answer should exit 0. The starter fails because it leaves the cached title in place.

Before opening [solution.md](./solution.md), answer: Why must deletion follow the successful database write? Can this order guarantee that a delayed cache miss never reintroduces an old value? What would a 500 error after an already-committed database update wrongly suggest?

## Run the same answer against Redis

[Start the disposable Redis fixture and install the dependencies](./README.md#576-replace-the-memory-adapter-with-a-real-redis-client). Then check your answer with the real Redis adapter.

```sh
node check-redis.mjs ./my-update.mjs
```

Exit `1` means the answer, a live assertion or cleanup failed. Exit `2` means the file, invocation or Redis setup needs attention. The checker prints `PASS` after it confirms both test keys are gone and closes the client.

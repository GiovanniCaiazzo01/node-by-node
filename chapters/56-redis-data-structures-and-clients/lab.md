# Lab — Make a ticket view temporary

A support agent asks for a quick lookup of ticket 10's public title and status. Store that small view in Redis, but make sure it does not remain forever when the underlying ticket changes.

Before running the checker, [start the disposable Redis server and install the dependencies](./README.md#563-run-a-disposable-redis-instance) if you have not already done so. Keep Redis running until the checker finishes. The checker creates a unique key for each run and passes it to your function.

From this chapter directory, create a copy of [starter.mjs](./starter.mjs).

```sh
test -e my-view.mjs || cp starter.mjs my-view.mjs
```

1. In `my-view.mjs`, implement the missing 60-second lifetime for the entire hash key.
2. Keep `title` and `status` as separate hash fields. Return those fields using `hGetAll`; do not serialize the object as a string.
3. Run `node check.mjs starter.mjs` to see the missing-expiry failure. After editing your copy, run `node check.mjs ./my-view.mjs`. The checker reads the stored hash directly and verifies both fields and a TTL greater than zero and no more than 60 seconds.
4. Read the `WRONGTYPE` check in `check.mjs`. Explain why `GET` fails on a hash, even though its fields hold strings.
5. Explain what remains in Redis if the client fails between `HSET` and `EXPIRE`. How would you close that gap?

**Success criteria.** Your answer and the [reference solution](./solution.mjs) exit 0 on the disposable Redis server. The unchanged starter exits 1 for the missing TTL. Exit 2 indicates an invalid invocation, missing answer file or Redis setup problem. The checker deletes its own keys even when an assertion fails.

Try the exercise before reading [solution.md](./solution.md).

# Lab — Keep stopped replicas out of routing

A Support Desk reverse proxy knows three replicas. `alpha` and `bravo` are ready; `charlie` is not. The selection cursor records how many successful choices have been made. The starter uses the cursor modulo the entire array length, so it can choose `charlie` even though the readiness check failed.

Edit a copy of [starter.mjs](./starter.mjs) named `answer.mjs` without reading the reference code first. Keep the exported function name `chooseReadyReplica(replicas, cursor)` and return an object `{ replica, nextCursor }`.

**Acceptance criteria:**

1. Given two ready replicas and cursor 0, select the first. With cursor 1, select the second.
2. Ignore replicas with `ready: false` when rotating. Keep the original objects; do not mutate the supplied array.
3. When none are ready, return `{ replica: null, nextCursor: cursor }`; do not use up a turn.
4. For a successful choice, advance the cursor exactly once. If a replica is ready but the cursor is already `Number.MAX_SAFE_INTEGER`, throw `RangeError` because there is no safe next cursor.
5. Reject a negative or non-safe-integer cursor, a non-array input, or an empty array slot. Each replica needs a string `id` and a boolean `ready`.

From this chapter directory, create the copy and run the checker. Run it again after editing `answer.mjs`.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node --test replicas.test.mjs
```

The candidate check should fail before your fix and pass afterward. The reference tests exercise two independent HTTP processes and the proxy. They also check that `starter.mjs` still has its bug, so leave that file intact. After attempting your own solution, compare [solution.md](./solution.md) and [solution.mjs](./solution.mjs), then run `node check.mjs solution.mjs`.

**Reflect:** Why might a successful `/ready` response still be followed by an HTTP 502? Would you automatically retry a POST to create a ticket when the backend times out after receiving it?

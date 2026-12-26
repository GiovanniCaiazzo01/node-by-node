# Lab — Release failed request data

Support Desk records a small diagnostic note while an asynchronous request is in flight. A rejected database operation should not leave that note in a process-wide `Map`.

1. Copy `starter.mjs` to `my-answer.mjs`. Export `createInFlightTracker({ maxInFlight = 4, maxPayloadBytes = 8192 } = {})`.
2. Return `run(id, payload, work)` (async) and `activeIds()` (array). While `work` is unsettled, keep one entry for its ID. Once it resolves **or rejects**, release the entry. Propagate the work's original result or error.
3. Reject duplicate IDs that are still active. Reject a new request if `maxInFlight` entries are already active. An ID may be reused once its earlier operation finishes.
4. Validate configuration: `maxInFlight` must be an integer from 1 to 1000; `maxPayloadBytes` from 1 to 65536. Validate a nonempty ASCII-alphanumeric/hyphen ID at most 40 characters, a string payload no larger than the UTF-8 byte budget, and a function `work` **before retaining anything**.
5. Do not assert that `rss` or `heapUsed` must decrease after cleanup. Removing your reference is the testable contract; collection and allocator release happen on their own schedules.

```sh
cd chapters/70-heap-gc-and-memory-leaks
test -e my-answer.mjs || cp starter.mjs my-answer.mjs
# Edit my-answer.mjs
node check.mjs my-answer.mjs
node --test memory.test.mjs
```

The checker verifies that work returns its original value or error, and that a finished request releases both its ID and its slot. It also checks invalid requests, duplicate IDs, the default limits and the exact UTF-8 byte boundary. Rejection messages are up to you. The starter should fail because it retains rejected requests. The checker imports and executes your candidate, so use only trusted local code.

Read [solution.md](./solution.md) after trying the lab. For the memory investigation behind the exercise, see the [lesson](./README.md).

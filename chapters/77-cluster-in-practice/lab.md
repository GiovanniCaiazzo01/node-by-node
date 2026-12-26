# Lab — Stop a restart loop before shutting down

A Support Desk primary process manages two HTTP workers. One worker exits unexpectedly. Starting one replacement may restore capacity, but starting workers indefinitely can hide an ongoing crash and waste resources. During an intentional shutdown, **starting any replacement is a bug**.

Implement `replacementsNeeded({ desired, live, remainingRestarts, shuttingDown })` in a copy of [starter.mjs](./starter.mjs). Return the number of processes the primary may start *now*.

Your contract:

- `desired` is a positive safe integer, at most 32; `live` is between zero and `desired`.
- `remainingRestarts` is a non-negative safe integer. It counts replacement launches still permitted, not attempts already spent.
- `shuttingDown` must be a boolean. If it is `true`, return zero even when workers are missing.
- Otherwise, return the smaller of the missing worker count and the remaining restart budget. Return zero if no replacement is needed.
- Reject invalid inputs with `RangeError`.

For `desired: 2, live: 1, remainingRestarts: 1`, return **1** during normal operation and **0** during shutdown. For `desired: 4, live: 1, remainingRestarts: 2`, return **2**, not three. With no remaining restarts, return zero.

```sh
cd chapters/77-cluster-in-practice
test -e my-answer.mjs || cp starter.mjs my-answer.mjs
# Edit my-answer.mjs, then:
node check.mjs my-answer.mjs
node --test cluster.test.mjs
```

The checker covers the 32-worker limit and rejects fractional or unsafe restart budgets. The cluster suite also starts real workers, replaces one and shuts down the primary.

The candidate checker imports only a **trusted local chapter file**, not code downloaded from the internet. The reference solution is separate: [solution.md](./solution.md) and [solution.mjs](./solution.mjs).

**Reflection:** Why is setting `shuttingDown = true` *before* disconnecting workers important? Would an unlimited restart budget improve availability if every new worker fails at startup? Does this policy by itself prevent a rapid series of crashes or guarantee a healthy replacement?

# Explained solution — Use the idle slot first

The exercise has **two separate resources**: a Worker ready to run a task, and a waiting-queue entry. The queue is only useful when all Workers are occupied. Therefore check for a free Worker **before** checking queue capacity.

1. Validate every input. Negative active counts, fractions, active work above the Worker count, or a queue longer than its capacity would make the decision meaningless.
2. If `active < size`, return `start`. Queuing a task in this state adds wait without increasing useful parallelism.
3. Only after every Worker is busy, check `queued < maxQueued` and return `queue`.
4. Otherwise return `reject`. Rejection is part of the contract, not a reason to enlarge the array secretly.

The executable [reference solution](./solution.mjs) re-exports [the tested admission function](./admission.mjs) used as the lesson's model. Run:

```sh
node check.mjs solution.mjs
node check.mjs starter.mjs
```

The solution is a **decision rule**, not a full concurrent scheduler. Actual admission still needs to account for races between submissions, replies, failures and shutdown. [The pool](./pool.mjs) demonstrates these moving parts: it assigns work synchronously within `submit()`, frees one slot per validated reply, rejects when the queue fills, and fails outstanding work after a Worker error. A production scheduler may add priority, timeout, cancellation and per-user fairness policies, each with additional complexity.

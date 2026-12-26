# Solution — Budgeted worker replacement

The essential distinction is between an **unexpected exit** and an **intentional shutdown**. Missing workers are not sufficient reason to fork a new process. First check whether the application is stopping; then check if it has any replacement launches left.

The [reference answer](./solution.mjs) calls the same [replacement policy](./plan.mjs) as the primary. That policy validates the counts and returns:

```js
if (shuttingDown) return 0;
return Math.min(desired - live, remainingRestarts);
```

Validation prevents a negative or fractional count from producing nonsensical decisions. A small upper bound on `desired` is an **exercise policy**, not a Node.js worker limit. The [starter](./starter.mjs) only counts missing workers, so it may replace them during shutdown or exceed the restart budget.

```sh
node check.mjs solution.mjs  # expected success
node check.mjs starter.mjs   # expected failure: shutdown replacement
node --test cluster.test.mjs
```

The actual primary in [cluster-service.mjs](./cluster-service.mjs) uses the same policy. It sets `stopping = true` before calling `cluster.disconnect()`. Otherwise, worker `exit` events caused by shutdown could trigger new forks. In the demonstration, one restart is available; after it is spent, the primary reports reduced capacity instead of launching replacements without bound.

**Limits:** An integer budget alone does not implement backoff, a time-window crash limit, health checks, a deployment supervisor, draining long-running requests, or persistence. If the remaining workers cannot serve traffic, preserving a process count is not availability. In production, a process manager or container orchestrator usually provides these controls.

# Explained solution — One shared capacity boundary

The unsafe starter only looks for a local slot. With active counts `[2, 1]`, the second consumer appears to have a free slot. But the fleet already has three active operations, so sending one more would exceed the gateway's shared budget.

The [reference solution](./solution.mjs) uses the same [capacity function](./capacity.mjs) as the offline coordinator. Validate every active count first. `Array.from` turns an empty array slot into `undefined`, which fails the integer check. Sum the active counts **before** selecting a consumer:

```js
const total = active.reduce((sum, count) => sum + count, 0);
if (total >= globalLimit) return null;
```

Only then choose the least busy consumer with an available local slot. The tie-breaker makes the answer predictable for tests. If the shared cap has been lowered while operations are running, new admissions stop; existing operations continue to their completion. A safety policy must not claim it cancelled side effects it cannot undo.

`node --test fleet.test.mjs` checks these decisions and a run with two separate Node processes. The rule works because one coordinator sees every active job. If several hosts each decided from their own snapshot, they could all see a free slot and exceed the limit together.

In BullMQ, a queue-wide limit can instead be configured through `Queue.setGlobalConcurrency()`, which keeps the shared count in Redis. Each worker also has its own `concurrency` option. Follow the [chapter's live demo instructions](./README.md#813-translate-the-limits-to-bullmq) to check the shared limit with two worker processes.

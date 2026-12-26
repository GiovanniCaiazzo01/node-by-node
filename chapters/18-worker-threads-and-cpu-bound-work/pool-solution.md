# Explained solution — Reusing a bounded set of Workers

The reference implementation lives in [pool.js](./pool.js). The first lab's [runner.js](./runner.js) creates one Worker for each call. This version uses up to four Workers **per batch** and assigns multiple jobs to each one. The Workers stop when the batch ends. A server would keep them alive between requests and close them at shutdown.

## Put limits at the boundary

Validate the entire input array, Worker count, optional `AbortSignal` and trusted factory before creating a thread. The batch is capped at 64 jobs and 4 Workers. An empty input has no work to schedule. An already-aborted signal starts no work.

## Store the result where it belongs

`next` is the index of the next unsent job. Each **slot** holds one Worker and its active index. When a reply arrives, check that its index matches the active job; then save the count in `results[index]`, not at the end of the array. The same slot may dispatch a new job immediately. A different slot can finish earlier without rearranging outputs.

Only a bounded number of `postMessage` calls are outstanding: one per slot. The rest wait in the parent, where cancelling them is as simple as never sending them.

## Treat failures as a batch decision

An unexpected message, `error`, `messageerror`, early `exit` or sending failure starts a single shutdown path. Setting `closing = true` immediately prevents further dispatch. The same shutdown path handles an `AbortSignal` event. Worker listeners remain attached *during* termination so a late Worker event cannot become an unhandled error; afterward, the implementation removes them.

`Promise.allSettled()` waits for the requested terminations, even if one rejects. Cleanup takes its list of Workers after the synchronous factory call has finished. This includes a Worker returned by a factory that triggers cancellation during creation. The function keeps the original job failure, even if the value is `undefined`. Successful work rejects if cleanup itself fails. If any job fails, the pool discards previously computed results.

Cancellation stops future scheduling and asks Node.js to terminate running Workers. External effects a Worker already caused are not rolled back. A long-lived pool in a real service would also need a bounded queue, per-job timeouts and replacement of crashed Workers.

## Test and measure

```sh
node pool-check.mjs ./pool.js
node pool-example.js
npm run bench
```

The checker uses fake Workers to control reply order, failures and shutdown, plus one case with real Workers. [Section 18.5](./README.md#185-measure-the-costs-before-deciding) discusses the benchmark.

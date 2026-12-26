# Lab extension — A bounded pool for CPU calculations

You already asked one Worker to count primes. Now consider five independent calculations. Starting five new Workers at once can consume more resources than you intended, and starting a new Worker for every small job pays startup costs repeatedly.

Implement `runPrimeBatch(limits, { size = 2, signal, makeWorker } = {})` in a copy of [pool-starter.js](./pool-starter.js). Each Worker uses the same [prime-worker.js](./prime-worker.js) message format as the first lab: `{ index, limit }` in, `{ index, count }` out. The trusted `makeWorker` hook allows the checker to supply fake Workers; otherwise create `new Worker(new URL('./prime-worker.js', import.meta.url))`.

The observable contract is:

1. Accept an array of **at most 64** integers between **2 and 2,000,000**, inclusive. Accept a Worker count of **1–4**. Reject invalid arguments *before* creating any Worker. An empty array resolves to `[]` without starting a thread.
2. Create at most `min(size, limits.length)` Workers. Each receives **one unfinished job at a time**, but can receive another job after replying. Return results in **input order**, even if Workers finish in another order.
3. Reject replies with the wrong index or an invalid count. Fail the batch on a Worker `error`, `messageerror`, unexpected `exit` or a synchronous `postMessage()` error. Do not dispatch queued jobs after failure.
4. If `signal` is already aborted, reject with an `AbortError` before creating Workers. If it aborts during work, stop dispatching, call `terminate()` on each created Worker and **await** shutdown. Rejection may wait for termination; this is not a strict deadline.
5. Release your `message`, `error`, `messageerror`, `exit` and `abort` listeners. Await termination after success as well as failure. An error during termination should not replace the original job failure.

Run this from the chapter directory:

```sh
test -e pool-answer.js || cp pool-starter.js pool-answer.js
node pool-check.mjs ./pool-answer.js
```

The checker has real Worker cases and deterministic fake-Worker cases, including late messages, failures, cancellation and delayed termination. Compare your implementation with the [explained pool solution](./pool-solution.md) only after attempting the lab.

Optional experiment: run `npm run bench` after passing the tests. What does your machine show? Would more Workers help a service that spends its time waiting for I/O?

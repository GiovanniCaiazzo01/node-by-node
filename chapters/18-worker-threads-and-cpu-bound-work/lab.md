# Lab — Ask one Worker to count primes

Implement `runPrimeJob(limit, { makeWorker } = {})` in your own copy of [starter.js](./starter.js). The Worker in [prime-worker.js](./prime-worker.js) accepts `{ index: 0, limit }` and replies with `{ index: 0, count }`. Use `new Worker(new URL('./prime-worker.js', import.meta.url))` by default.

Your function should:

1. Reject limits outside the safe-integer range **2–2,000,000**, including strings and fractions, with `RangeError`. Reject a nonfunction factory with `TypeError`. Validate before creating a Worker.
2. Allow a trusted `makeWorker` test hook. Otherwise create one real Worker. Send exactly one job and resolve the count only after a valid reply.
3. Reject wrong reply indexes or non-integer/negative counts, an `error` event, an `exit` event before a reply, and a `postMessage()` failure.
4. Call `terminate()` and await its Promise whether the job succeeds or fails. Keep the `error` listener attached until shutdown settles, then remove the request's `message`, `error` and `exit` listeners. A late Worker event must leave the job outcome intact. If both the job and termination fail, reject with the original job failure.

Try it without reading [solution.md](./solution.md):

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
node check.mjs ./lab-answer.js
```

The checker runs a real Worker and fake Workers to trigger failure events deterministically. Continue with the [bounded-pool lab](./pool-lab.md) after passing this first exercise.

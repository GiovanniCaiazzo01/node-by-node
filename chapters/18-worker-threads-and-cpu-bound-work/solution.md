# Explained solution — one request and one reply

The reference implementation is [runner.js](./runner.js). It first rejects invalid limits and a bad `makeWorker` argument. This prevents launching a new thread for input we already know cannot work.

The parent creates a Worker using `new URL('./prime-worker.js', import.meta.url)`. This resolves the script relative to the source file instead of depending on the current working directory. The parent attaches `message`, `error` and `exit` handlers **before** it calls `postMessage({ index: 0, limit })`.

The reply carries the same job index to guard against accepting a message intended for another job. The code accepts only a nonnegative safe integer count. Worker exit **before** a reply is a failure even if the exit code is zero; the caller did not get an answer.

A reply finishes the job, but it does not prove that the Worker has stopped. `terminate()` is asynchronous. Keep the `error` listener attached until termination settles, or a late Worker error can become an unhandled `error` event in the parent process. A `settled` flag preserves the first job outcome. The `finally` block removes all three listeners after waiting for termination, even if that wait fails. If the job failed first, the caller receives its original failure value, including `undefined`. After a successful job, a termination failure rejects the request.

The `makeWorker` parameter is a trusted test seam. The checker can supply a small `EventEmitter` stand-in that records sent jobs, replies in a chosen order and emits errors. That is easier than making a real Worker crash at the right moment.

A new Worker per job is still expensive. The [pool lab](./pool-lab.md) builds on this contract to reuse threads, limit concurrency and support cancellation.

```sh
node check.mjs ./runner.js
npm test
```

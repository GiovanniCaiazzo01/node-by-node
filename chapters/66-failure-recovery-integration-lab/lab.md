# Lab — recover a notice after a worker crash

A ticket update already committed to the Chapter 62 model. A relay places a notification in the fake queue. The sender records the effect, but the worker disappears before acknowledging the job.

**Your task:** Copy `starter.mjs` to `my-cycle.mjs`. Export `createRecoveryCycle({ db, queue, send })`, returning an asynchronous `runCycle({ afterEnqueue, afterEffect } = {})`. Keep the same input contract as the starter and use the existing `relayPending()` and `createNoticeProcessor()` imports.

A successful cycle should relay pending intent, inspect one queued job (if any), process it, run the optional `afterEffect` fault hook and **only then** acknowledge the job. If there is no job, return `{ handled: false }`. If work completes, return `{ handled: true, eventId: job.id }`. Do not swallow exceptions; callers must know a retry is needed.

Pass criteria:

- A normal run publishes the outbox event, processes one job and leaves the queue empty.
- A cycle with no queued work returns `{ handled: false }` without calling the sender. When two jobs await processing, the first cycle handles one and leaves the other queued.
- Queue failure leaves the already committed ticket update and outbox intent intact.
- Relay failure after enqueue leaves the intent available for replay with the same event ID.
- Sender failure or the `afterEffect` crash leaves the queued job available to a later runner.
- A later attempt using the same event ID does not produce a second recorded effect in the provided idempotent sender fixture.
- A second ticket transition gets its own event ID. Denied ticket updates and private job fields must not become notifications.

Run from this directory:

```sh
test -e my-cycle.mjs || cp starter.mjs my-cycle.mjs
node check.mjs ./my-cycle.mjs
```

The starter should fail. Read `fixture.mjs` to understand the queue, and try to fix the cycle before opening `solution.mjs` or `solution.md`.

## Extension — What actually survives a process crash?

After finishing the core exercise, run `node process-crash.mjs` and `node --test process-crash.test.mjs`. The second demonstration forks a real Node.js child worker and terminates it **after** the sender fixture records the effect but **before** the parent acknowledges the job.

Explain, without reading the solution first, why the replacement can find the same job, why it makes a second sender attempt without a second recorded delivery, and what would happen if **the parent holding both maps** terminated instead. Which of the three maps would have to move to PostgreSQL, Redis or the email provider for the system to survive that?

Also consider an acknowledgement failure in the **parent**, after the worker has successfully requested the sender effect. Run `node --test process-crash.test.mjs` and find the acknowledgement-failure case. Why must the parent report a failure rather than count the job as acknowledged? Why does this fixture retain the job, and why would a lost acknowledgement reply from a real queue be harder to interpret?

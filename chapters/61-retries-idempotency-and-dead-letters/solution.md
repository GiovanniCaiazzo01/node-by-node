# Solution: preserve the event identity across retries

[solution.mjs](./solution.mjs) exports the reference implementation from [notice.mjs](./notice.mjs).

The first important choice is **which operation the key identifies**. `ticketId` identifies a ticket, not one notification. A ticket can move from `open` to `in_progress`, then to `resolved`. Those are distinct events. Their keys must be different even though they refer to the same ticket. A retry of the *same* event must preserve its original key. Generating a new random key in the worker would defeat deduplication.

The second choice is to validate before the effect. `readNotice` checks the job name and the exact four public fields, the event ID format, positive safe integer IDs and the supported statuses. It converts bad input to `PermanentNoticeError`. The worker can map this error to BullMQ's `UnrecoverableError` rather than wasting retries on a poison job.

Finally, the processor awaits the injected sender and **does not catch its transient failure**. An actual queue must see that failure. The key helps only if the destination stores it durably and refuses to repeat the effect. The fake gateway in `example.mjs` uses an in-memory `Set`, which would not survive a restart or be shared between replicas.

Run the checks:

```sh
node example.mjs
node check.mjs solution.mjs
node check.mjs starter.mjs
node --test notice.test.mjs
```

So why can't the key alone guarantee exactly-once delivery? Because the worker only passes it along. The guarantee, if there is one, belongs to the destination.

## Optional Redis exercise: explained outcomes

The first job should finish on attempt **two**, because the fake sender records the event ID and then deliberately throws after the first effect. BullMQ sees a normal error and uses the configured retry/backoff policy. On the second call, the sender's `Set` already contains the same event ID, so it does not record a second effect. If the process holding that `Set` restarted between the attempts, the effect would be recorded twice.

The job with an unexpected field should enter BullMQ's **failed** set after attempt **one**. The processor detects the bad payload before calling the fake sender and maps `PermanentNoticeError` to BullMQ's `UnrecoverableError`. The third job has a different event ID despite sharing ticket 12, so it should complete in one attempt and add the second simulated effect.

The extra `queue.add()` with the first event's retained `jobId` should not trigger processing again while the completed job still exists. That behavior is *enqueue deduplication*, not idempotency of a sender's side effects. If the finished job is removed, the same ID can be enqueued anew; the processor then runs a second time. Read [BullMQ retries](https://docs.bullmq.io/guide/retrying-failing-jobs), [UnrecoverableError](https://docs.bullmq.io/patterns/stop-retrying-jobs), and [auto-removal](https://docs.bullmq.io/guide/queues/auto-removal-of-jobs) for the real state transitions and retention rules.

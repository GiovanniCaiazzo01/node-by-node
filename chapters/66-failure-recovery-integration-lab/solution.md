# Explained solution — acknowledge after processing

Compare your function with [solution.mjs](./solution.mjs). The key correction is the position of `queue.ack(job.id)`. It comes **after** the awaited notice processor and after the optional `afterEffect` hook.

The order matters. `relayPending()` preserves an outbox row when `queue.add()` fails or when a fault interrupts the relay before the publish marker. The relay retries with the original event ID rather than inventing a second ID. The fake queue refuses a duplicate addition while that ID is retained.

Once a job is available, `createNoticeProcessor(send)` checks its envelope and sends a payload with the stable event ID as `idempotencyKey`. A sender outage throws before the ack. A crash injected after the sender effect also throws before the ack. Both leave a job the next runner can inspect again.

The sender test double holds a receipt set shared across runner instances. On replay it sees the same ID and avoids recording a second delivery. A real provider has to store those receipts durably.

Why not acknowledge first, as the starter does? If the processor then fails, the queue contains no job to retry. Why not mark the outbox as complete only after the email is sent? Because the outbox tracks *queue publication*, whereas the queue tracks *job processing*. If one flag tried to cover both, a crash would leave you unable to tell whether the job was never queued or never finished.

## Explained extension — a child dies, the parent remains

In [process-crash.mjs](./process-crash.mjs), the parent owns the queue map and the sender's receipt set. The worker in [process-worker.mjs](./process-worker.mjs) calls the same Chapter 61 notice processor as the lab. The sender request crosses an IPC channel, but only the parent performs the fixture's sender effect. After the sender confirms it, the worker exits with code 77, before telling the parent to acknowledge the job.

The parent observes the child exit without a completion message, so the job stays in the queue. A replacement process reads the retained job and sends the same idempotency key. The fixture accepts a second *attempt* but does not record a second *delivery*. After the replacement reports completion, the parent acknowledges the job. 

If the parent process had died, both maps would disappear. The outbox belongs in PostgreSQL, the job in a persistent queue, and the receipts with the sender or in a database table. The [capstone](../../capstone/README.md) does exactly that.

## Explained extension — an acknowledgement fails

The child can finish processing while the parent fails to remove the job from its queue. In this fixture, `queue.ack()` throws **before** it deletes anything. The parent catches that synchronous error inside its `message` event listener, reports `queue acknowledgement failed` and leaves `acknowledged` false. A replacement child tries the same event ID. The sender's shared receipt set prevents a second fixture delivery.

Without the catch, a thrown exception in this event listener terminates the parent, the very process holding the queue map. A real acknowledgement is harder to interpret, because the queue may have removed the job before the reply was lost. Either the job runs again, which the event ID makes harmless, or it is already gone, which is also correct because the effect happened.

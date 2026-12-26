# 61. Retries, idempotency and dead letters

A worker sends an email, then loses its connection before it can report success. The queue may try the same job again. **How do we retry a temporary failure without sending the same notification twice?**

In [Chapter 60](../60-bullmq-and-durable-job-queues/README.md), you put a ticket-status notification into BullMQ. This chapter separates three decisions: *should this failure be retried?*, *would repeating the work change the result?*, and *what happens after the last attempt?*

## 61.1 One job, several attempts

An **attempt** is one execution of a job's processor. BullMQ limits them with `attempts` and waits between them according to `backoff`:

```js
{
  attempts: 3,
  backoff: { type: 'exponential', delay: 1_000 },
  removeOnFail: false
}
```

This allows three attempts in total. The delays after the first and second failures are 1,000 and 2,000 milliseconds. When many jobs fail together because a provider is down, they also retry together; BullMQ's `backoff.jitter` option spreads them out.

Retrying helps only with temporary failures. A **poison job** fails every time, for example because its saved data is invalid. Retrying it wastes capacity, so reject it on the first attempt. In a BullMQ worker, throwing `UnrecoverableError` stops further retries for that job.

A job that runs out of attempts moves to BullMQ's **failed set**. Some systems move such jobs to a separate queue for manual review, called a *dead-letter queue* (DLQ). The failed set can play that role, but only if someone watches it. Nobody is notified by default, and with `removeOnFail: false` it grows forever, so set a retention limit in production.

## 61.2 A second attempt can repeat a successful effect

Suppose the worker calls an email gateway successfully but crashes before it completes the job. On the next attempt, the queue cannot know that the gateway already sent the email.

```mermaid
sequenceDiagram
  participant Q as Queue
  participant W as Worker
  participant G as Email gateway
  Q->>W: attempt 1 (evt-00000001)
  W->>G: send, key evt-00000001
  G-->>W: accepted
  Note over W: crashes before completing the job
  Q->>W: attempt 2 (evt-00000001)
  W->>G: send, key evt-00000001
  Note over G: key already seen, no second email
```

**Idempotency** means that repeating an operation has the same result as doing it once. To let the gateway recognize a repeat, give each ticket-status *event* one stable ID, such as `evt-00000001`, and send it on every attempt. The ticket ID is not enough, because ticket 12 may change status more than once and each change deserves its own email.

[notice.mjs](./notice.mjs) validates the stored job and forwards the event ID as an idempotency key:

```js
await send(
  { ownerId: 7, ticketId: 12, status: 'resolved' },
  { idempotencyKey: 'evt-00000001' }
);
```

Sending a key only *asks* for idempotent handling. The destination must remember the key and refuse to repeat the effect. Check your provider's documentation: some APIs support idempotency keys, usually for a limited time such as a day, and many email APIs do not.

If yours does not, you can record sent event IDs in your own database, but a gap remains. Recording before sending can lose an email after a crash; recording after sending can duplicate one. Choose the failure you prefer. The gap closes completely only when the effect itself is a row in the same database, written in the same transaction as the event ID.

The job now has four fields: Chapter 60's three plus `eventId`. The server must create that ID once, when the status change happens. Generating it inside the worker would give every attempt a new key.

## 61.3 Watch a repeat and a poison job

From this chapter's directory, on Node.js 22 or newer, run:

```sh
node example.mjs
node --test notice.test.mjs
```

Expected output for the example:

```text
transient: completed after 2 attempts; planned 1000ms
replay: completed; effects still 1
new event on the same ticket: effects now 2
poison: failed after 1 attempt (permanent)
outage: failed after 3 attempts (exhausted); planned 1000,2000ms
```

[attempt-model.mjs](./attempt-model.mjs) runs the processor in a loop and records the backoff delays instead of waiting for them. The fake gateway in the example keeps a `Set` of the keys it has seen. The first call fails before any effect. Replaying the same event succeeds without a second effect, and a new event for the same ticket creates one.

## 61.4 Translate the policy to BullMQ

The live version needs two more pieces: a stable `eventId` when the job is created, and a mapping from `PermanentNoticeError` to BullMQ's `UnrecoverableError` in the worker:

```js
import { UnrecoverableError } from 'bullmq';
import { createNoticeProcessor, PermanentNoticeError } from './notice.mjs';

const processor = createNoticeProcessor(realSender);
const bullmqProcessor = async job => {
  try {
    return await processor(job);
  } catch (error) {
    if (error instanceof PermanentNoticeError) {
      throw new UnrecoverableError('invalid ticket-status notification');
    }
    throw error; // Let BullMQ apply the bounded retry policy.
  }
};
```

You can also pass the event ID as BullMQ's `jobId`. While a job with that ID exists, BullMQ ignores another `add()` with the same ID. This prevents duplicate *jobs*, with two limits:

- Once the job is removed, the same ID can be added again.
- A retained *failed* job also counts as existing. Adding it again does nothing, so use `job.retry()` to run failed work again.

It does not prevent duplicate *effects*, because one job can still run twice.

When a job fails for good, find out whether the cause was temporary, fix it, then decide whether to retry. The earlier attempts may have had an effect, so a manual retry needs the same event ID. Keep payloads and provider tokens out of your logs.

### Observe the retry policy in real Redis (optional)

This demo shows the actual BullMQ job states in Chapter 56's disposable Redis, still with a simulated sender. From `chapters/61-retries-idempotency-and-dead-letters/`, start or reuse that server. If starting it fresh, make sure port `127.0.0.1:16379` is free.

```sh
docker compose -p node-by-node-ch56 -f ../56-redis-data-structures-and-clients/compose.yaml up -d --wait --wait-timeout 45
npm ci
npm run demo:live
```

[demo-live.mjs](./demo-live.mjs) adds three jobs before starting one worker:

1. For the first event, the fake sender records the effect and then throws, as if the reply were lost. BullMQ retries, and the sender recognizes the event ID.
2. The second job contains an unexpected field. The worker throws `UnrecoverableError`, so it fails on the first attempt.
3. The third job is a new event for the same ticket and records a second effect.

It then adds the completed first job again under the same `jobId`. The output should be:

```text
retry: completed after 2 attempts; one simulated effect
poison: failed after 1 attempt; sender not called
distinct event: completed; 2 simulated effects total
duplicate enqueue: retained job ID; no new attempt
removed isolated demo queue
```

The script checks the real job states and `attemptsMade` before printing, and exits nonzero on a mismatch. The fake sender's `Set` lives in the worker process, so restarting that process would lose its memory of sent events. A real sender needs durable storage for its keys.

When you are finished with Redis, use the [Chapter 56 cleanup command](../56-redis-data-structures-and-clients/README.md#566-stop-the-disposable-redis-instance).

## 61.5 Lab: keep one key per event

Read [lab.md](./lab.md), copy [starter.mjs](./starter.mjs), and implement `createNoticeProcessor(send)`. The starter uses the ticket ID as its key. Run:

```sh
node check.mjs starter.mjs   # expected FAIL: wrong idempotency key
node check.mjs solution.mjs  # expected PASS
```

Then read the [explained solution](./solution.md).

**Recap:** retry temporary failures a limited number of times and reject invalid jobs immediately. Carry one event ID through every attempt, and make sure the destination uses it. Watch the failed set, because nothing else will.

[Previous chapter](../60-bullmq-and-durable-job-queues/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../62-the-dual-write-problem-and-outbox/README.md)

## Further reading

- [Retrying failing jobs](https://docs.bullmq.io/guide/retrying-failing-jobs): attempts, backoff and jitter.
- [Stop retrying jobs](https://docs.bullmq.io/patterns/stop-retrying-jobs): `UnrecoverableError`.
- [Idempotent jobs](https://docs.bullmq.io/patterns/idempotent-jobs): BullMQ's own advice on repeatable processors.
- [Job IDs](https://docs.bullmq.io/guide/jobs/job-ids): how duplicates are detected.
- [Auto-removal of jobs](https://docs.bullmq.io/guide/queues/auto-removal-of-jobs): retention limits.

[Verification record](../../docs/verification/61-retries-idempotency-and-dead-letters.md)

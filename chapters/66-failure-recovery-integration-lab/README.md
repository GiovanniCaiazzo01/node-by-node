# 66. Failure-recovery integration lab

A Support Desk administrator resolves a ticket. The database records the change, but the queue goes offline. Later, a worker sends the notification and crashes before acknowledging the job. **How can the next attempt recover the work without forgetting the ticket change or sending a second notification?**

This lab connects code from two earlier chapters: the [Chapter 62 outbox and relay](../62-the-dual-write-problem-and-outbox/README.md) and the [Chapter 61 notice processor](../61-retries-idempotency-and-dead-letters/README.md). An in-memory queue and sender let us fail each step on demand. The [local capstone](../../capstone/README.md) repeats the scenario with PostgreSQL, Redis and a BullMQ worker.

## 66.1 Follow the intent through four boundaries

```text
Ticket + outbox intent -> relay -> queued job -> sender effect -> job acknowledgement
                DB commit       queue add       send           ack
```

The ticket update and its outbox row commit together. A relay moves the event to a queue. A worker processes the queued event, and the sender remembers its idempotency key. An **acknowledgement** (ack) then tells the queue that the job finished.

Any step after the commit can fail, and the order of the last two decides what happens. An ack issued *before* the effect can lose work. An ack issued *after* the effect can be missed during a crash, so the effect is attempted again. We choose the second and make repeats harmless with a stable **event ID** for each ticket change.

## 66.2 Run the complete offline drill

From this chapter directory, with Node.js 22 or newer:

```sh
node example.mjs
node --test recovery.test.mjs
```

Expected output:

```text
committed: resolved, pending intents: 1
queue offline: pending intents 1
relay crashed: queued jobs 1, pending intents 1
worker crashed: queued jobs 1, deliveries 1
recovered: evt-00000001, queued jobs 0, deliveries 1
```

Read [example.mjs](./example.mjs) and [fixture.mjs](./fixture.mjs) next to the output:

1. The queue throws `queue unavailable`. The outbox row stays pending.
2. The relay is interrupted after `add()` but before it marks the row published. The next run adds the job again with the same `jobId`, and the queue ignores the duplicate.
3. The sender records an effect, and the worker crashes before its ack. The job stays queued.
4. A new runner processes the job again. The sender recognizes the event ID, so there are two attempts but one delivery.

## 66.3 Observe an actual worker-process crash

An exception inside one function does not end an operating-system process. The next demonstration starts a real child process with `fork()`, lets it die, and replaces it:

```sh
node process-crash.mjs
node --test process-crash.test.mjs
```

It prints:

```text
child exited 77: pending=1, deliveries=1
replacement exited 0: pending=0, deliveries=1, send attempts=2
```

The parent owns the outbox, the queue and the sender's record of event IDs. The child runs the notice processor and asks the parent to send over **inter-process communication (IPC)**. Once the parent confirms the send, the child calls `process.exit(77)` without reporting completion. The parent has recorded a delivery but has not acknowledged the job.

A second child receives the same job and asks to send it again. The sender recognizes the event ID, the child reports completion, and only then does the parent remove the job.

Read [the child worker](./process-worker.mjs), [the parent controller](./process-crash.mjs) and [the tests](./process-crash.test.mjs). The tests also cover a sender outage, a malformed job and an empty queue.

### When the acknowledgement itself fails

The sender can succeed, the worker can report completion, and `queue.ack()` can still throw. The controller catches that error and reports `queue acknowledgement failed`. Without the `catch`, the error would escape the `message` listener and end the parent process. The job stays queued, and the next attempt repeats the send with the same event ID.

This fixture fails *before* it removes the job, so we know the job is still there. Over a network you would not know: the queue may have accepted the ack and lost the reply. Repeatable processing covers both cases.

## 66.4 The important limitation

The outbox, queue and sender records are all `Map` and `Set` objects in the parent process. If the parent dies, everything is lost. This lab teaches the order of operations. Surviving a real restart takes:

- a PostgreSQL outbox and a relay whose claims expire;
- a queue with persistence, such as BullMQ on Redis with the append-only file enabled;
- a sender that remembers event IDs durably, or a provider that does.

BullMQ also behaves differently in one respect. It detects a dead worker when the job's lock expires, returns the job to the queue once by default, then moves it to the failed set if it stalls again. The [capstone check](../../capstone/README.md#run-the-recovery-drill) lets you watch this with real processes and storage.

## 66.5 Lab: move the acknowledgement to the right side

Open [lab.md](./lab.md). The [starter](./starter.mjs) acknowledges a job *before* running the processor. That works until the sender fails or the worker dies, and then the job is gone. Implement `createRecoveryCycle()` so that every failure leaves something to retry.

```sh
node check.mjs ./starter.mjs   # expected FAIL: worker crash after sender effect
node check.mjs ./solution.mjs  # expected PASS
```

The checker imports and executes your file, so run it only on code you trust. It inspects the state left after each failure, not only whether an exception was thrown. Compare with the [explained solution](./solution.md) afterwards.

**Recap:** keep the outbox row until the queue has the job, and keep the job until its effect is confirmed. Reuse the event ID on every attempt so the destination can ignore repeats.

[Previous chapter](../65-google-sign-in-with-openid-connect/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../67-performance-experiments-and-baselines/README.md)

## Further reading

- [BullMQ stalled jobs](https://docs.bullmq.io/guide/jobs/stalled): how a real queue notices a dead worker.
- [Node.js child processes](https://nodejs.org/api/child_process.html): `fork()`, IPC messages and exit events.
- [Node.js `process.exit()`](https://nodejs.org/api/process.html#processexitcode): what is skipped when a process exits immediately.

[Verification record](../../docs/verification/66-failure-recovery-integration-lab.md)

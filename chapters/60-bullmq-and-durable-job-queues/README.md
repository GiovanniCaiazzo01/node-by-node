# 60. BullMQ and durable job queues

A support-desk user closes a ticket, but the email sender is offline. The user should not have to wait on an HTTP request until the email service returns. How can we **record work now** and let another process attempt it later?

Chapter 59 showed why Redis Pub/Sub cannot do this: an offline subscriber misses the message. A **job queue** keeps a record of pending work in a shared backend. This chapter uses **BullMQ**, a Node.js queue library, with the Redis service from [Chapter 56](../56-redis-data-structures-and-clients/README.md). The emails are simulated.

## 60.1 Producer, queue and worker

A **producer** adds a job, which is a small description of work. A **worker** takes a waiting job and runs a processor function. By default BullMQ stores the queue's state in Redis; version 6 can also use PostgreSQL.

```mermaid
flowchart LR
  H["HTTP handler"] -->|"queue.add()"| W["waiting"]
  subgraph R["Redis"]
    W --> A["active (locked)"]
    A -->|"processor throws, attempts left"| D["delayed"]
    D -->|"after backoff"| W
    A --> C["completed"]
    A -->|"no attempts left"| F["failed"]
  end
  A <-->|"runs the processor"| P["Worker process"]
```

The worker does not have to be online when the producer adds a job. A worker launched later finds the job waiting. A successful `queue.add()` therefore means "Redis accepted the job", not "the email was sent".

A waiting job is only as durable as the Redis behind it. By default Redis takes occasional snapshots, so a crash can lose recent jobs; the BullMQ documentation recommends enabling the append-only file (AOF). Redis must also use `maxmemory-policy noeviction`, because evicting keys to free memory would corrupt the queue. The [Chapter 56 Compose file](../56-redis-data-structures-and-clients/compose.yaml) disables persistence, so in this lab jobs survive a missing worker but not a Redis restart.

## 60.2 Describe the job, not the entire ticket

Run the dependency-free example from this directory with Node.js 22 or newer:

```sh
node example.mjs
node --test queue.test.mjs
```

Expected output:

```text
queued without a worker: 1
simulated email requested for ticket 12
waiting after simulated work: 0
```

[example.mjs](./example.mjs) replaces the queue with an array. That is enough to watch the producer in [producer.mjs](./producer.mjs) select fields and the processor in [processor.mjs](./processor.mjs) handle the result.

The producer builds `{ ownerId, ticketId, status }` and leaves out private notes and tokens. Job data sits in Redis, often for days, and shows up in dashboards and logs, so keep it small and free of secrets. `ownerId` comes from the verified session, not from the HTTP body. The processor validates the stored job again before calling its sender, because an older version of the producer may have written it.

`queue.add('ticket-status-email', data, options)` also sets the retry policy. Here a job gets at most three attempts with a fixed two-second delay between them. If the processor throws and attempts remain, BullMQ schedules another.

## 60.3 Observe a real separate process (optional Redis exercise)

Start or reuse the [disposable Redis from Chapter 56](../56-redis-data-structures-and-clients/README.md). If starting it fresh, make sure port `127.0.0.1:16379` is free.

```sh
# From chapters/60-bullmq-and-durable-job-queues/
docker compose -p node-by-node-ch56 -f ../56-redis-data-structures-and-clients/compose.yaml up -d --wait --wait-timeout 45
npm ci
npm run demo:live
```

[demo-live.mjs](./demo-live.mjs) creates a randomly named queue and adds one job *before* it starts [worker-once.mjs](./worker-once.mjs) as a separate Node.js process. It then verifies that the job reached `completed`, and removes its own queue. If it reports that Redis is unavailable, repeat the Compose command and rerun it.

BullMQ connects through `ioredis`, and the two sides need different settings. The producer uses `maxRetriesPerRequest: 1` and a short command timeout, so an HTTP handler gets an error quickly when Redis is down. The worker must use `maxRetriesPerRequest: null`, because it holds a blocking command open while it waits for jobs and has to survive reconnects.

When you are finished with Redis, use the [Chapter 56 cleanup command](../56-redis-data-structures-and-clients/README.md#566-stop-the-disposable-redis-instance).

## 60.4 A completed job may still run twice

A worker holds a lock while it processes a job and renews it regularly. If the worker crashes, or blocks its event loop too long to renew the lock, the job becomes *stalled* and BullMQ gives it to another worker. The first worker may already have sent the email. This is **at-least-once** processing: the same job can run more than once, so its processor must be safe to repeat. [Chapter 61](../61-retries-idempotency-and-dead-letters/README.md) works through duplicates, backoff and exhausted jobs.

Adding the job can fail too. If `queue.add()` rejects, do not tell the caller that work was queued. PostgreSQL may already have committed the ticket update by then, and nothing records that an email is still owed. [Chapter 62](../62-the-dual-write-problem-and-outbox/README.md) solves that with an outbox.

## 60.5 Lab: reject unsafe job payloads

Read [lab.md](./lab.md) and copy [starter.mjs](./starter.mjs) to your own file. The starter stores the entire ticket object in the job. Add validation, field selection and error propagation, then compare:

```sh
node check.mjs starter.mjs   # expected rejection: unsafe job fields
node check.mjs solution.mjs  # expected PASS
```

The [explained solution](./solution.md) covers each choice.

**Recap:** a queue separates accepting work from performing it. Jobs wait for workers as long as Redis keeps them, so configure persistence and `noeviction`. Expect a job to run more than once.

[Previous chapter](../59-pubsub-and-delivery-guarantees/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../61-retries-idempotency-and-dead-letters/README.md)

## Further reading

- [BullMQ queues](https://docs.bullmq.io/guide/queues) and [workers](https://docs.bullmq.io/guide/workers): the core API.
- [Going to production](https://docs.bullmq.io/guide/going-to-production): persistence, eviction and connection settings.
- [Connections](https://docs.bullmq.io/guide/connections): what `maxRetriesPerRequest` changes.
- [Stalled jobs](https://docs.bullmq.io/guide/jobs/stalled): when a job is given to another worker.

[Verification record](../../docs/verification/60-bullmq-and-durable-job-queues.md)

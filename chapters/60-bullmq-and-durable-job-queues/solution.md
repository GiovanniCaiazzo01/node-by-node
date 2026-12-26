# Solution: the queue accepts a small, checked description

[solution.mjs](./solution.mjs) re-exports the producer from [producer.mjs](./producer.mjs). The producer first checks safe integer IDs and the three supported statuses, then builds a new object. Creating a new object matters: it cannot accidentally store `internalNote`, a bearer token or a future private field added to the HTTP request.

After validation, `queue.add('ticket-status-email', payload, options)` hands the description to the queue. An awaited successful add means BullMQ accepted the job into its configured backend, not that an email was sent or that the job survived a Redis crash. An error is propagated so the application can make an explicit decision about the request. Chapter 62 deals with the case where PostgreSQL has already committed.

`attempts: 3` and the fixed backoff limit how often a failing job is retried. They do not prevent duplicate effects, for example after a worker loses its lock. [Chapter 61](../61-retries-idempotency-and-dead-letters/README.md) introduces idempotency and exhausted jobs. The producer keeps completed and failed jobs so the demo can inspect them. In a real service, set limits such as `removeOnComplete: { count: 1000 }`, or Redis memory grows without bound.

The function trusts its caller to supply an `ownerId` from the verified session, after authorizing the ticket change. The worker in [processor.mjs](./processor.mjs) also validates incoming job data. A separate process can read a pending job when it eventually starts, but it must use the same queue name and Redis backend.

Run the checks:

```sh
node check.mjs solution.mjs
node check.mjs starter.mjs
node --test queue.test.mjs
```

The checker needs no Redis. The `npm run demo:live` command in the [optional Redis exercise](./README.md#603-observe-a-real-separate-process-optional-redis-exercise) observes a real waiting job cross the producer/worker process boundary.

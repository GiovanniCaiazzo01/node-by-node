# Lab: enqueue a safe ticket-status email job

Your support desk has already authenticated the caller and committed a ticket status update. Build a **producer**, not a mail sender. The task is to submit the minimum work description to a queue for a separate consumer.

Copy [starter.mjs](./starter.mjs) to `my-producer.mjs`. Export `createTicketJob(queue)`. The `queue` object has an async `add(name, data, options)` method, just like the BullMQ queue API.

Your returned async function takes a trusted `{ ownerId, ticketId, status }` object and must:

- Reject invalid IDs (positive safe integers only) or statuses other than `open`, `in_progress`, `resolved` before reaching the queue.
- Add one `ticket-status-email` job with **exactly** those three fields. Never copy `internalNote`, tokens, passwords or an entire ticket row.
- Set `attempts: 3` and fixed 2000-ms retry backoff.
- Return the underlying `queue.add` result, and **propagate** a queue error. A failed add must not be reported as accepted work.

Run the deterministic checker with Node.js 22 or newer, no Redis required:

```sh
test -e my-producer.mjs || cp starter.mjs my-producer.mjs
# Edit my-producer.mjs, then run the checks.
node check.mjs my-producer.mjs
node check.mjs starter.mjs
node check.mjs solution.mjs
node --test queue.test.mjs
```

The checker compares the payload fields and verifies that the caller receives the original queue result or error. The unmodified starter fails because it includes private fields. When finished, read [solution.md](./solution.md). Explain how a stored job can wait for a worker and still be lost, and why a worker might run a job more than once.

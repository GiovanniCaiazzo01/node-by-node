# Lab: use one idempotency key for each status-change event

The support desk may process a saved email job twice. Assume the producer now adds a stable `eventId` to each job when the status change occurs; Chapter 60's version did not. Build a processor that forwards that exact key to a sender. The sender is an injected function; you do **not** need Redis, BullMQ or an email account to complete this lab.

Copy [starter.mjs](./starter.mjs) to `my-processor.mjs`. Export `createNoticeProcessor(send)`, which returns an async function accepting a `ticket-status-email` job. The job data must contain **exactly** `eventId`, `ownerId`, `ticketId`, and `status`.

Success criteria:

- Check that `eventId` is a string matching `evt-` followed by 8–56 lowercase letters, digits or hyphens; reject malformed names, invalid positive IDs, unknown statuses and extra/private job fields **before** calling the sender.
- Forward only `{ ownerId, ticketId, status }`, plus `{ idempotencyKey: eventId }` as the second sender argument. Two attempts of one event must use the same key. Two different events on one ticket must use different keys.
- Reject bad job data with `PermanentNoticeError` from [notice.mjs](./notice.mjs). Do not catch a sender outage or claim success on its behalf; the queue needs that failure to retry later.
- Return `{ acceptedBySender: true }` after an awaited sender success. The sender accepting a message is not proof that the user received it.

Use Node.js 22+ from this chapter directory:

```sh
test -e my-processor.mjs || cp starter.mjs my-processor.mjs
# Edit my-processor.mjs, then run the checks.
node check.mjs my-processor.mjs
node check.mjs starter.mjs
node check.mjs solution.mjs
node --test notice.test.mjs
```

The unchanged starter fails because it uses `ticketId` as the idempotency key. The checker holds a sender's acknowledgement open and verifies that your processor waits for it. It also checks invalid job data and propagation of a sender failure. Read [solution.md](./solution.md) after your attempt. In one sentence, explain why an idempotency key by itself cannot guarantee exactly-once delivery.

## Optional extension: distinguish retry from a poison job on BullMQ

Before reading the explanation in `solution.md`, predict the results of `npm run demo:live` with Chapter 56's **disposable** Redis: which of three jobs complete, how many attempts each uses, and how many unique simulated effects are recorded. Why does retrying an already *processed* event not record another effect in this exercise? Why would that protection disappear if its fake sender restarted?

Follow the commands in [the lesson](./README.md#observe-the-retry-policy-in-real-redis-optional). Then find the assertions in [demo-live.mjs](./demo-live.mjs) that check each prediction. What would happen if you added the first event again after removing its completed job?

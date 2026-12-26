# 59. Pub/Sub and delivery guarantees

A support-desk administrator resolves a ticket. A connected user's screen should hear about the change. Could we use the **same message** to guarantee that an email is sent, even if the email worker is offline?

Not with ordinary Redis Pub/Sub. It suits live notifications, but it does not keep a job waiting for a disconnected worker. This chapter makes that difference visible before [Chapter 60](../60-bullmq-and-durable-job-queues/README.md) introduces a job queue.

## 59.1 A channel is a live conversation, not an inbox

**Publish/subscribe (Pub/Sub)** separates the sender from its listeners. A sender **publishes** a message to a named **channel**. Clients that have **subscribed** to that channel receive it. The sender does not choose the individual receivers.

```text
Status update -> PUBLISH desk:tickets:changed -> connected listener A
                                         \----> connected listener B
                                         \----> offline listener: nothing
```

Redis Pub/Sub is **at-most-once**: a message arrives once or not at all. Redis does not wait for your application to confirm it, keep missed messages or retry after an error. Publishing with no subscribers stores nothing. A subscriber that reads too slowly can also lose messages, because Redis disconnects it when its output buffer exceeds the configured limit.

An **acknowledgement** says that some step occurred, so always ask which step. Redis `PUBLISH` returns the number of subscribers the message was sent to. It does not say that a notification appeared on a screen or that an email was sent.

## 59.2 Observe loss without network timing

Run the example from this directory with Node.js 22 or newer:

```sh
node example.mjs
node --test memory-pubsub.test.mjs
```

[example.mjs](./example.mjs) uses [memory-pubsub.mjs](./memory-pubsub.mjs), a small in-process model. It has `subscribe`, `publish` and a manual `deliver()` step that Redis does not have. The extra step lets us disconnect a listener *between* publication and handling without sleeps or network races.

Expected output:

```text
without listeners: 0
with one listener: 1
processed: 1 (resolved)
while offline: 0
after reconnect, without new publish: 0
matched listeners before failure: 2
failed handlers: 1
```

Follow the events in order:

1. With no subscriber, the publication reaches nobody. Connecting later does not recover it.
2. With a subscriber, a publication matches one recipient. Calling `deliver()` invokes its handler.
3. After disconnecting, another publication matches nobody. Reconnecting does not replay it.
4. A broken handler fails even though the publication matched two listeners. Nothing retries it.

## 59.3 What a successful publish does not guarantee

Imagine that the support desk performs:

```text
1. UPDATE ticket status to resolved in PostgreSQL
2. PUBLISH { ticketId: 12, status: 'resolved' }
3. Return HTTP 200
```

This can fail in several places. The process could stop after the update and before publishing. The listener could be offline. A listener could receive the message and then fail while sending email. None of these failures leaves behind a job to retry.

Pub/Sub still fits a signal such as "refresh your ticket list now", because the interface can fetch the current status from the API after it reconnects. Work that must eventually be attempted, such as sending an email, needs a stored job. The next chapters build that up: [Chapter 60](../60-bullmq-and-durable-job-queues/README.md) stores jobs with BullMQ, [Chapter 61](../61-retries-idempotency-and-dead-letters/README.md) handles retries and duplicates, and [Chapter 62](../62-the-dual-write-problem-and-outbox/README.md) closes the gap between the database and the queue.

## 59.4 Channels are not authorization

A channel name such as `desk:ch59:owner:7:status` routes messages. It does not prove who is listening. The server must authenticate the user and choose the channel from the verified session, as in [Chapter 50](../50-authorization-and-resource-ownership/README.md). Never subscribe a connection to a channel name sent by the browser. Redis itself also needs network and access controls, because any client that can connect to it can subscribe to anything its account allows.

Send a small event, such as `{ ticketId: 12, status: 'resolved' }`, rather than the whole ticket row. The client can fetch the rest through the authorized API.

## 59.5 A real Redis connection changes the transport, not the guarantee

In Redis, `SUBSCRIBE channel` starts listening and `PUBLISH channel payload` broadcasts to the clients subscribed at that moment. Use a separate connection for subscribing: with Redis's older RESP2 protocol, a subscribed connection accepts almost no other commands. The [node-redis Pub/Sub guide](https://redis.io/docs/latest/develop/use-cases/pub-sub/nodejs/) creates one with `client.duplicate()`.

A **Redis Stream** is a different structure. It retains entries, so a consumer can catch up after a disconnection. Consumer groups add explicit acknowledgement. Streams are the closer match when you want replay without a full job queue.

## 59.6 Lab: notify only the affected owner

Use [lab.md](./lab.md) to implement `createStatusFeed(bus)`, starting with [starter.mjs](./starter.mjs). The starter broadcasts every event through one shared channel, so one owner sees another owner's notifications. The checker rejects that leak.

```sh
node check.mjs starter.mjs
node check.mjs solution.mjs
```

The [solution](./solution.md) and [solution.mjs](./solution.mjs) explain owner-scoped channels and what the return value means.

## 59.7 Observe actual Redis transport

The [optional live lab](./lab.md#live-redis-transport-extension) uses two `redis-cli` sessions against Chapter 56's disposable Redis. You will watch a subscriber receive a message, miss one while disconnected, and receive only new ones after reconnecting. The [explained answer](./solution.md#live-redis-transport-extension) lists the expected observations.

**Recap:** Pub/Sub sends a message to whoever is subscribed right now. An offline or failing subscriber misses it for good. Use it for hints that the client can recover from, and stored jobs for work that must happen.

[Previous chapter](../58-rate-limiting-and-identity/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../60-bullmq-and-durable-job-queues/README.md)

## Further reading

- [Redis Pub/Sub](https://redis.io/docs/latest/develop/pubsub/): delivery semantics, patterns and sharded channels.
- [Redis `PUBLISH`](https://redis.io/docs/latest/commands/publish/): the meaning of its return value.
- [node-redis Pub/Sub guide](https://redis.io/docs/latest/develop/use-cases/pub-sub/nodejs/): subscribing from Node.js.
- [Redis Streams](https://redis.io/docs/latest/develop/data-types/streams/): retained entries and consumer groups.

[Verification record](../../docs/verification/59-pubsub-and-delivery-guarantees.md)

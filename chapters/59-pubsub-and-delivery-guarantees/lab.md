# Lab: a private live notification, not an email job

The support-desk backend has just committed a ticket status change. Send a **best-effort live notification** to the ticket's owner, without showing it to anyone else. The authenticated server supplies `ownerId`; it is not taken from an untrusted HTTP body.

Work in a copy of [starter.mjs](./starter.mjs) named `my-feed.mjs`. Export `createStatusFeed(bus)`, where `bus` has the `subscribe(channel, listener)` and `publish(channel, message)` methods from [memory-pubsub.mjs](./memory-pubsub.mjs).

Your returned object must support:

- `listen(ownerId, onStatus)` — register one listener for only that owner, and return a function that disconnects it.
- `announce({ ownerId, ticketId, status })` — publish a small event containing **only** `ticketId` and `status`, returning the number of matched listeners (not a completed-job count).
- Positive safe integer IDs, and only the statuses `open`, `in_progress`, or `resolved`. Reject invalid input before publishing.

Check these behaviors: owners 7 and 8 can be listening at the same time, but a change for owner 7 must reach only owner 7. After the last owner-7 listener disconnects, publishing for owner 7 returns zero. A new listener must not receive those old messages. A private `internalNote` field supplied in an event must not be forwarded.

From this chapter directory, create the copy before editing. Then run the checks.

```sh
test -e my-feed.mjs || cp starter.mjs my-feed.mjs
# Edit my-feed.mjs, then run the checks.
node check.mjs my-feed.mjs
node check.mjs starter.mjs
node check.mjs solution.mjs
```

A valid solution exits 0. The starter must fail **because it delivers to a different owner**, not because of missing packages. Do not add a message backlog or a retry loop; Pub/Sub offers neither. After completing the lab, read [solution.md](./solution.md) and explain why a successful `announce` cannot prove that a user saw the notification.

## Live Redis transport extension

Open two terminals in `chapters/59-pubsub-and-delivery-guarantees/`. Define this helper in both terminals so they address the same disposable Chapter 56 Compose project:

```sh
redis59() {
  docker compose -p node-by-node-ch56 \
    -f ../56-redis-data-structures-and-clients/compose.yaml "$@"
}
```

In **terminal B**, start or reuse the service once. If starting it fresh, make sure port 16379 is free.

```sh
redis59 up -d --wait --wait-timeout 45
redis59 exec -T redis redis-cli INFO server
```

In **terminal A**, leave a single subscriber running and wait for its subscription acknowledgement:

```sh
redis59 exec redis redis-cli --raw SUBSCRIBE desk:ch59:exercise:owner:7:status
```

In **terminal B**, with the subscriber connected:

```sh
redis59 exec -T redis redis-cli PUBSUB NUMSUB desk:ch59:exercise:owner:7:status
redis59 exec -T redis redis-cli PUBLISH desk:ch59:exercise:owner:7:status '{"ticketId":12,"status":"resolved"}'
redis59 exec -T redis redis-cli PUBLISH desk:ch59:exercise:owner:8:status '{"ticketId":13,"status":"open"}'
```

Predict the subscriber count, both publication counts and which payload terminal A sees. Disconnect terminal A with Ctrl-C, **confirm a zero owner-7 subscriber count** using `PUBSUB NUMSUB`, and only then publish while offline:

```sh
redis59 exec -T redis redis-cli PUBSUB NUMSUB desk:ch59:exercise:owner:7:status
redis59 exec -T redis redis-cli PUBLISH desk:ch59:exercise:owner:7:status '{"ticketId":14,"status":"resolved"}'
```

Reconnect terminal A with the original `SUBSCRIBE` command. After its acknowledgement, publish a *fresh* event from terminal B:

```sh
redis59 exec -T redis redis-cli PUBLISH desk:ch59:exercise:owner:7:status '{"ticketId":15,"status":"open"}'
```

Did ticket 14 reappear? Did ticket 15 arrive? Make your predictions before checking the [solution](./solution.md#live-redis-transport-extension). Stop the subscriber in terminal A with Ctrl-C. Run `redis59 down -v` from terminal B if you started the project solely for this exercise. If you still need Redis for another chapter, leave it running.

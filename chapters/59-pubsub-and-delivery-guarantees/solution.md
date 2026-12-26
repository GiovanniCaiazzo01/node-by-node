# Solution: scope the channel and keep the promise modest

[solution.mjs](./solution.mjs) chooses one channel per trusted owner ID:

```js
function channelForOwner(ownerId) {
  return `desk:ch59:owner:${positiveId(ownerId, 'ownerId')}:status`;
}
```

`listen` and `announce` call that **same** function. Two owners therefore subscribe to different channels. This solves the lab's accidental cross-owner broadcast; it does not authenticate anyone. The backend must take `ownerId` from its verified session and ticket lookup.

The published object contains only `ticketId` and `status`. Building a new object keeps `internalNote`, and any private field added later, out of the message. The return value is the number of matched listeners. None of them has handled the event yet, so it cannot prove that a user saw the notification.

The [starter](./starter.mjs) uses one `desk:ch59:status` channel for all users. With users 7 and 8 listening, publishing a ticket for user 7 sends the event to both. The [checker](./check.mjs) fails on that specific confidentiality error. This is a plausible mistake when moving from a single-user demo to a multi-tenant backend.

After all of owner 7's subscribers disconnect, `announce` returns zero. Re-subscribing later receives **new** publications only. If a status notification is missed, the UI can fetch the latest authorized ticket from PostgreSQL through the API. An email needs a stored job instead, which is the subject of Chapter 60.

To check the result:

```sh
node check.mjs solution.mjs
node check.mjs starter.mjs
node --test memory-pubsub.test.mjs
```

## Live Redis transport extension

With exactly one owner-7 subscriber, `PUBSUB NUMSUB` should return channel 7 and **1**. The ticket-12 `PUBLISH` should return **1** and its payload should appear in terminal A. Publishing ticket 13 on owner 8's different channel should return **0** and not reach terminal A.

Once terminal A disconnects and `NUMSUB` confirms **0**, publishing ticket 14 should return **0**. Reconnecting does not replay ticket 14. After the subscription acknowledgement, ticket 15's new publication should return **1** and appear in terminal A. If you see a higher count, look for another subscriber left open in a terminal.

`SUBSCRIBE` acknowledges subscription, `NUMSUB` counts current subscribers and `PUBLISH` counts clients to which the server sent a message. None of the three tells you whether an application handled the message.

# Explained solution — Store a hash and set its lifetime

The simplest reference implementation is in [solution.mjs](./solution.mjs):

```js
await client.hSet(key, { title: ticket.title, status: ticket.status });
await client.expire(key, 60);
return client.hGetAll(key);
```

`HSET` stores fields in the Redis hash. The next command installs a TTL on the key. `HGETALL` returns the current field values. The checker independently reads the key type, fields and TTL. A missing TTL is visible as `-1`, even when the fields were saved correctly.

With Redis running and the npm package installed, check both versions:

```sh
node check.mjs starter.mjs
node check.mjs solution.mjs
```

The starter passes the value assertions and fails the TTL assertion. The reference passes both. `check.mjs` also expects a `WRONGTYPE` error when it reads a hash with `GET`: a key has one type, and `GET` works only on strings.

**The gap between the two calls:** if the process fails after `HSET`, the key survives without an expiry and can serve an old ticket view indefinitely. Sending both commands in one transaction closes it:

```js
await client.multi()
  .hSet(key, { title: ticket.title, status: ticket.status })
  .expire(key, 60)
  .exec();
```

Redis then runs both commands together or, if the connection drops before `EXEC` arrives, neither. The view can still be up to 60 seconds out of date. Chapter 57 covers what to do when the ticket changes.

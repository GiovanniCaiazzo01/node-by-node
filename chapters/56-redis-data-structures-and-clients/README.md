# 56. Redis data structures and clients

Imagine the Support Desk page needs to display a short maintenance notice. Reading the notice from PostgreSQL on every request may be unnecessary. Redis can hold a temporary copy, but what should we store, when should it disappear, and what happens if Redis is unavailable?

**Redis** is a separate network service that stores values under keys. We will use three of its data structures from a Node.js client. PostgreSQL remains the source of truth for tickets, and the real API gets no cache until [Chapter 57](../57-cache-aside-and-invalidation/README.md) has covered invalidation and failure handling.

## 56.1 A key has a type

Redis is not a JavaScript `Map` inside your Node.js process. Each command travels to a separate server, which stores or retrieves the value. A *key* is the value's name. The *value type* controls which commands make sense.

| Redis type | Example command | Support Desk example |
| --- | --- | --- |
| **String**: bytes associated with one key | `SET`, `GET` | A short notice |
| **Hash**: named fields under one key | `HSET`, `HGETALL` | A small ticket view with title and status |
| **Set**: unique, unordered members | `SADD`, `SMEMBERS` | Tags on a ticket |

Three more types come up often. A list preserves an ordered sequence, a sorted set orders members by score, and a stream records appended entries. Chapter 59 returns to streams, and Chapter 60 uses a queue library built on several of these types.

A hash does not become a string because its fields contain text. Asking `GET` to read a hash produces a `WRONGTYPE` error. A set promises no order, so our example sorts the returned members in JavaScript to make the output repeatable.

## 56.2 Expiration is a policy, not persistence

A **time to live (TTL)** limits how long a key remains usable. `SET key value EX 90` writes a string with a 90-second lifetime in one command. `HSET` creates hash fields but sets no lifetime; `EXPIRE key 90` then gives the whole hash key 90 seconds.

`TTL key` reports the remaining seconds. `-1` means the key exists without an expiry; `-2` means the key is absent. The number can drop between two commands, so our checks assert a range instead of an exact value.

There is a small failure window between a successful `HSET` and a separate `EXPIRE`. If the client crashes there, the hash stays without a TTL. The example leaves that window open so you can see it. To close it, send both commands in one `MULTI`/`EXEC` transaction:

```js
await client.multi().hSet(key, fields).expire(key, 90).exec();
```

A TTL also says nothing about surviving a restart. Redis has separate persistence modes: periodic snapshots (RDB) and an append-only file (AOF). The disposable server below disables both, so stopping it loses everything. Do not store the only copy of a ticket in it.

## 56.3 Run a disposable Redis instance

You need Node.js 22+, Docker Compose and the `redis` npm package, the official Node.js client. Start in this chapter directory:

```sh
docker compose -p node-by-node-ch56 -f compose.yaml up -d --wait --wait-timeout 45
npm ci
node --test keyspace.test.mjs
node example.mjs
node check.mjs
```

`compose.yaml` publishes Redis only on `127.0.0.1:16379`. With `--wait`, Compose waits until the container's health check receives `PONG`. Before starting it, check that no other application uses that port. Keep Redis running for the lab.

Do not run `FLUSHDB`, `FLUSHALL` or `KEYS *` on a shared server: the first two delete other people's data, and `KEYS` blocks Redis while it scans every key. The example generates a fresh UUID for every run, uses only keys beginning with `desk:ch56:`, and deletes exactly those keys in a `finally` block. It also refuses any other connection URL.

If the example prints `SETUP` and exits 2, run `npm ci`, confirm that the Compose command succeeds, then retry. A failure after connecting exits 1.

## 56.4 Read the example slowly

Open [example.mjs](./example.mjs) and [client.mjs](./client.mjs). The example writes a string, a hash and a set, then reads them back. The output should look like:

```text
Scheduled maintenance
Cannot log in (open)
login, urgent
Notice TTL: <a positive number up to 90> seconds
```

The client connects once, does the work and closes. Its options suit a short command-line program:

- `connectTimeout` gives the TCP connection two seconds.
- `socketTimeout` closes the socket after five seconds without traffic, so the program exits even if the port accepts connections but Redis never answers.
- `reconnectStrategy: false` makes a lost connection an immediate error.

A long-running service needs a different policy. It should reconnect with increasing delays, and it must decide what requests do in the meantime. In both cases, attach an `error` listener: without one, a connection error becomes an unhandled `error` event and terminates the process.

A connection error is also different from an empty reply. A failed Redis request should not grant access, create a ticket or change who owns one.

## 56.5 Try it yourself

In [lab.md](./lab.md), complete a small `storeTicketView` function. It must store a ticket's public `title` and `status` as a hash with a 60-second TTL. The unfinished [starter.mjs](./starter.mjs) omits the expiration. Run the checker against both versions:

```sh
node check.mjs starter.mjs
node check.mjs solution.mjs
```

The starter exits 1 with `lab ticket view must expire`. The [reference solution](./solution.md) exits 0. Exit 2 means the invocation, answer file, npm install or Redis setup needs attention.

## 56.6 Stop the disposable Redis instance

You can leave Redis running for Chapter 57. When you are finished with the Redis exercises, return to this directory and stop it.

```sh
docker compose -p node-by-node-ch56 -f compose.yaml down -v
```

The Redis image declares an anonymous volume at `/data`. The `-v` option removes that volume with the container.

**Recap:** choose a Redis type by the operation your application needs, and give temporary data an explicit lifetime. Redis is another service on the network, so decide what your code does when it is slow, unreachable or empty after a restart.

[Previous chapter](../55-security-review-and-ci-gates/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../57-cache-aside-and-invalidation/README.md)

## Further reading

- [Redis data types](https://redis.io/docs/latest/develop/data-types/): what each type offers and costs.
- [node-redis connection guide](https://redis.io/docs/latest/develop/clients/nodejs/connect/) and [client configuration](https://github.com/redis/node-redis/blob/master/docs/client-configuration.md): timeouts and reconnection.
- [EXPIRE](https://redis.io/docs/latest/commands/expire/) and [TTL](https://redis.io/docs/latest/commands/ttl/): exact expiry behavior.
- [Redis transactions](https://redis.io/docs/latest/develop/using-commands/transactions/): what `MULTI`/`EXEC` guarantees.
- [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/): RDB and AOF tradeoffs.

[Verification record](../../docs/verification/56-redis-data-structures-and-clients.md)

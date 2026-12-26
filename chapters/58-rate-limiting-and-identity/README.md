# 58. Rate limiting and identity

Someone keeps retrying the support-desk login endpoint. We want to slow down repeated attempts without making unrelated users share one budget, and without letting an attacker get a fresh budget by changing an HTTP header. How do we count attempts, and who do we count them *for*?

A **rate limit** says how many attempts an identity may make over time. This chapter uses a **fixed window**: the first attempt opens a 20-second window, and an identity may spend three attempts before the server returns HTTP **429 Too Many Requests**. The small numbers make the example easy to follow; they are not a recommended login threshold.

[Chapter 57](../57-cache-aside-and-invalidation/README.md) used Redis for temporary copies that could safely be lost. A rate limiter needs more: several service instances must agree on one counter, and simultaneous requests must not lose increments.

## 58.1 First decide whose budget it is

A client can send this header:

```http
X-Forwarded-For: 203.0.113.44
```

That line does not prove the client owns the address. Any HTTP client can write it. A reverse proxy, a server that forwards incoming traffic to your application, may set the header honestly, but your application must know exactly which proxies it trusts and that they overwrite whatever the client sent.

We use two kinds of identity in [limiter.mjs](./limiter.mjs):

- For an authenticated request, `user:7` comes from a session the server already verified.
- For an anonymous request, `ip:192.0.2.10` comes from the socket's remote address. We ignore `X-Forwarded-For` because this example has no trusted proxy.

The `user:` and `ip:` prefixes prevent the two kinds from colliding.

IP limits are blunt. Users behind one office network or mobile carrier share an address, and an attacker can use many addresses. IPv6 makes this worse: a single customer usually controls at least a `/64` block, so production limiters count the prefix instead of the full address. This example counts full addresses.

A login endpoint has no authenticated user yet. Limiting only by the submitted account name lets an attacker lock out a victim; limiting only by IP misses a distributed attack. Real login protection usually combines both. Rate limiting is one defense among several and does not replace authentication.

In Fastify, `trustProxy` defaults to `false`. When a reverse proxy really sits in front of the service, set `trustProxy` to [that proxy's IP or CIDR range](https://fastify.dev/docs/latest/Reference/Server/#trustproxy) and block direct access to the application. With `trustProxy: true`, anyone who can reach the application directly can forge their address.

## 58.2 See an allowance expire

From this directory, with Node.js 22 or newer and no packages installed:

```sh
node example.mjs
node --test limiter.test.mjs
```

[example.mjs](./example.mjs) uses a `Map` and a manually advanced clock. The output is:

```text
request 1: 200
request 2: 200
request 3: 200
request 4: 429 Retry-After: 20
after expiry: 200
```

Every attempt consumes one count, including a rejected one. The window ends 20 seconds after the first attempt, not on a clock boundary. `Retry-After` tells the client how many seconds to wait, and shrinks as the window runs out. An HTTP handler sends it as a header on the 429 response.

Fixed windows have a known weakness: a burst can straddle two windows. A client could make one request at second 0, two at second 19 and three more at second 20, for five requests in about a second. Sliding-window and token-bucket algorithms smooth this out at the cost of more state.

The `Map` belongs to one Node.js process. Restarting loses the counts, and two instances would each grant a full budget. That is why the next step moves the counter to Redis.

## 58.3 A counter update must not be split between callers

A naive implementation reads the count, adds one and writes it back:

```text
Request A reads 0     Request B reads 0
Request A writes 1    Request B writes 1
```

Two requests happened, but the stored count is one. This is a **lost update**. Redis `INCR` avoids it by incrementing on the server in one step. A second problem remains: if the client sends `INCR` and then fails before sending `EXPIRE`, the key never expires and that identity can stay blocked forever.

[redis-counter.mjs](./redis-counter.mjs) puts both steps in one Lua script, which Redis runs on the server through `EVAL`:

```lua
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return {count, redis.call('TTL', KEYS[1])}
```

`KEYS[1]` is the rate-limit key and `ARGV[1]` is the window in seconds. The first attempt sets the expiration. `TTL` returns the seconds remaining. Redis runs no other client's commands while the script executes, so all callers see distinct counts.

The counter is still ordinary Redis data. A restart without persistence, or a failover to a replica that missed recent writes, resets some budgets.

## 58.4 Check a shared window on real Redis

The [live checker](./check-redis.mjs) opens two Redis connections and makes them share one counter. You need Docker Compose and npm. Start or reuse the disposable Chapter 56 server; if starting it fresh, make sure `127.0.0.1:16379` is free. From this chapter directory:

```sh
docker compose -p node-by-node-ch56 -f ../56-redis-data-structures-and-clients/compose.yaml up -d --wait --wait-timeout 45
npm ci
node check-redis.mjs
```

The checker looks for three allowed attempts and a 429 across the two connections, twelve concurrent calls returning exactly the counts 1 through 12, a separate budget for another identity, and a fresh counter after a two-second expiry. It then closes one client and verifies that `decide()` rejects instead of allowing the attempt.

`SETUP` with exit 2 means missing packages, a wrong endpoint or an unreachable Redis. `FAIL` with exit 1 means a failed assertion or cleanup. The checker deletes only its own keys.

Try the [lab extension](./lab.md#extension-observe-two-real-redis-clients), then read its [explanation](./solution.md#extension-the-shared-redis-counter).

## 58.5 When the shared counter is unavailable

What should a request do when Redis is down? [decide](./limiter.mjs) lets the error propagate, so the caller has to choose:

- **Fail closed:** reject the request, for example with `503 Service Unavailable`. This suits login and other endpoints that attract abuse.
- **Fail open:** allow the request without counting it. This can be reasonable for a public read endpoint where availability matters more.

Either way, monitor the Redis error rate and how often you return 429. A sudden rise in 429s may be an attack, or a limit that is too tight for legitimate users.

### See what happens across a real proxy

The [HTTP checker](./check-http.mjs) starts a small Fastify server and a forwarding proxy on temporary loopback ports. It needs the disposable Redis and npm packages from the previous section, and Linux, where `127.0.0.1` through `127.0.0.3` are all available by default.

```sh
npm run test:http
```

The proxy overwrites the forwarding header with the address of its incoming socket. It connects to Fastify from `127.0.0.2`, the only address Fastify trusts. A direct client is counted by its socket address, and a proxied client by the address the proxy reports. Each gets three accepted requests and then a 429 with `Retry-After`, even though the client sends a different `X-Forwarded-For` every time. Finally, the checker closes the limiter's Redis client and expects a `503`.

When you are finished with Redis, stop it with the [Chapter 56 cleanup command](../56-redis-data-structures-and-clients/README.md#566-stop-the-disposable-redis-instance).

## 58.6 Lab: reject a forged identity

Complete the [lab](./lab.md) in a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. The starter trusts a caller-supplied forwarding header. The checker sends several forged headers from the same socket address, and the fourth request must still return 429.

```sh
node check.mjs ./answer.mjs  # expected pass after your changes
node check.mjs starter.mjs   # expected failure
node check.mjs solution.mjs
```

The [solution](./solution.md) explains why [solution.mjs](./solution.mjs) ignores the header.

**Recap:** take the identity from something the client cannot forge, count each attempt in one atomic operation, and give every counter an expiry. Decide in advance whether each endpoint fails open or closed when the counter is unavailable.

[Previous chapter](../57-cache-aside-and-invalidation/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../59-pubsub-and-delivery-guarantees/README.md)

## Further reading

- [Redis INCR](https://redis.io/docs/latest/commands/incr/): includes rate-limiter patterns and the missing-expiry problem.
- [Redis Lua scripting](https://redis.io/docs/latest/develop/programmability/eval-intro/): how `EVAL` runs atomically.
- [Fastify `trustProxy`](https://fastify.dev/docs/latest/Reference/Server/#trustproxy): accepted values and their effect on `request.ip`.
- [429 Too Many Requests](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/429) and [`Retry-After`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After).

[Verification record](../../docs/verification/58-rate-limiting-and-identity.md)

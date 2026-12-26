# Explained solution — use a trustworthy identity

Compare [solution.mjs](./solution.mjs) with the starter. The solution ignores `headers`, because this application has no trusted reverse proxy. A caller can write any header, but cannot complete a TCP connection from an address it does not control.

For a signed-in request, `userId` is assumed to come from the server's already-verified session. `selectIdentity` rejects strings such as `'7'` and `0`; accepting a header or request-body value for `userId` would undo this boundary. For anonymous requests the function checks that `remoteAddress` parses as an IP address and keys the window on that address.

`decide` asks the counter to consume one attempt, then returns either `200` or `429` with a positive `retryAfter`. It does not catch a Redis error, so an outage never looks like an allowed request. The HTTP handler decides whether to return `503` or let the request through uncounted.

An IP address is still an imperfect identity. Many users can share one behind a NAT, and one attacker can use many. The same IPv4 client can also appear as `192.0.2.10` or `::ffff:192.0.2.10`, depending on how the server listens, so normalize the form before counting.

For the login question: counting only by email lets an attacker spend a victim's budget and lock them out. Counting only by IP misses attempts spread over many addresses. Use both, with a tighter limit on the IP and a response that slows the account down without blocking it completely.

The [Redis adapter](./redis-counter.mjs) replaces the `Map` with one Lua script that increments the counter and sets the first expiry on the server.

## Extension: the shared Redis counter

The two TCP clients use `createRedisCounter()` with the same random namespace. They therefore increment the **same** `user:7` key. Attempts 1–3 return 200 with remaining allowances 2, 1 and 0; attempt 4 gets 429 and a positive `Retry-After`. Other identities have their own keys.

Twelve concurrent `EVAL` calls on `user:9` produce twelve distinct counts, 1 through 12, though the clients' completion order is not guaranteed. Redis executes each script without interleaving another command, preventing the lost-update example. A network failure can still hide a reply: if you retry a call that Redis already ran, it counts twice.

Once `user:10`'s two-second key expires, its next call begins at count 1. Closing client A causes `decide()` to reject rather than silently allow. A real outage can behave differently, because a client that is reconnecting may queue commands instead of rejecting them. Client B then removes the run's five keys.

Use [the HTTP exercise](./README.md#see-what-happens-across-a-real-proxy) to check the 429 header, socket identity and proxy trust over loopback. It sends anonymous requests only.

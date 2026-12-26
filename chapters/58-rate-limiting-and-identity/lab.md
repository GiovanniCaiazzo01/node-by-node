# Lab — who spends the request budget?

The support desk permits three requests within a 20-second window. A fourth request from the same identity must get HTTP 429, even when the client changes `X-Forwarded-For` to claim a different IP address. A verified signed-in user has a budget tied to the account ID from the verified session, not to that header or the network address.

Copy [starter.mjs](./starter.mjs) to `answer.mjs`. Complete `evaluateRequest({ counter, userId, remoteAddress, headers })` so that:

- An authenticated request uses the positive integer `userId` supplied by the **trusted session verifier**. The HTTP client must not be able to set this argument directly.
- Otherwise, use the actual socket peer `remoteAddress`; ignore client-controlled forwarding headers in this chapter's **no trusted proxy** setup.
- The function returns the result of `decide` from [limiter.mjs](./limiter.mjs). It should not silently allow a request when the shared counter fails.
- A fourth request returns `{ status: 429, remaining: 0, retryAfter: 20 }` at the beginning of its window; another peer and another verified user each have their own quota.

From this chapter directory, create the copy before editing. Run the checker again after your changes.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs starter.mjs   # expected failure
node check.mjs solution.mjs
```

The starter must fail with `Forged X-Forwarded-For must not bypass the socket identity limit`. Your completed answer and the explained solution should pass. Exit `1` identifies a failing candidate. Exit `2` identifies a missing file or invalid invocation. The checker also verifies an independent authenticated budget and the reset after a controlled clock advance. It uses the in-memory counter, so it needs neither Fastify nor Redis.

For an extra challenge, decide how you would limit an unauthenticated login route. What could an attacker do to another user if you counted only by the submitted email address?

## Extension: observe two real Redis clients

Predict what two separate Redis connections should observe when A makes attempts 1 and 3 and B makes attempts 2 and 4 on the same `user:7` key. Three attempts are allowed within the window. What status and remaining allowance should each receive?

Next predict what a group of twelve concurrent `EVAL` calls should return, whether `user:8` shares `user:7`'s budget, what happens after the two-second key expires, and what happens if a closed client is asked to consume another attempt.

Run `npm ci`, then `node check-redis.mjs` with Chapter 56's disposable Redis running. Exit 2 means a setup problem, not a wrong prediction. Compare your answers with the [separate explanation](./solution.md#extension-the-shared-redis-counter).

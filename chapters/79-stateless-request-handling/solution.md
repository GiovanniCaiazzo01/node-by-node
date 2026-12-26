# Explained solution — No identity survives its request

The bug in [starter.mjs](./starter.mjs) is the module-level `lastSession`. Module variables live for the lifetime of a process and can be observed by different HTTP requests. A missing session is not permission to reuse the last successful lookup. After one user's request, that fallback can authorize a different token as the previous user.

The [reference implementation](./solution.mjs) parses the credential and performs a **fresh** shared-store lookup. It does not keep the returned identity after the request finishes:

```js
let session;
try {
  session = await readSession(bearer[1]);
} catch {
  return { status: 503, body: { error: 'session service unavailable' } };
}
if (!session || typeof session.userId !== 'string' || !session.userId) {
  return { status: 401, body: { error: 'authentication required' } };
}
```

There are two different failure meanings. A missing session is an **authentication failure** (401); the service cannot find a valid identity. An unavailable session service is a **dependency failure** (503); we cannot safely establish an identity right now. A fallback to a stale local identity would blur this distinction and could expose another user's ticket.

The code then calls `readTicket(ticketId)` and checks ownership. It replies 404 when the ticket is missing *or* owned by another user. This policy avoids confirming to a caller that someone else's ticket exists. The successful response contains only the permitted ticket fields.

Run:

```sh
node check.mjs solution.mjs  # expected exit 0
node check.mjs starter.mjs   # expected exit 1
node check.mjs               # expected exit 2 (usage)
```

The reference keeps the lookup in the request path for clarity. A real service needs bounded timeouts, a trusted and authenticated store connection, token expiration and revocation, secure session creation, availability planning and a shared **durable** ticket database. Replication can make the Node request handlers replaceable; it does not make every component stateless or solve shared-state consistency by itself.

# Chapter 79 — Stateless request handling

A user signs in to Support Desk. The next request reaches a different API replica. Does that replica still know who the user is?

If the first replica kept the user's session in a local JavaScript `Map`, the second replica will not see it. Worse, after a restart the first replica forgets that session too. We want a request to succeed or fail based on the **current shared identity**, not on which Node.js process happened to receive it.

## 79.1 What “stateless” means for a request handler

A **stateless request handler** does not rely on private memory from an earlier request to decide what the current request is allowed to do. Each request carries a credential. The handler verifies that credential against a trusted identity source, checks permission for the requested resource and returns a response.

This does **not** mean that the application has no state. Sessions, support tickets and job records still exist. They live in shared systems whose consistency, availability and durability need their own design. Stateless handlers make it easier to replace or add replicas; they do not remove database or session-store bottlenecks.

[Chapter 78](../78-replicas-and-load-balancing/README.md) showed how a reverse proxy distributes traffic across independent processes. Each replica there counted its own requests. A local counter is harmless; a local login session is not.

## 79.2 One session, two replicas

We use an **opaque session token**: a random credential that carries no readable user details. The server-side session store maps the token to a user. A client sends it in an `Authorization: Bearer …` header. Possessing the token grants access while it is valid, so it is sensitive and must not appear in logs or URLs.

```text
       GET /tickets/t-101       GET /tickets/t-101
            |                         |
       [replica alpha]           [replica bravo]
             \                       /
              [shared session store]
                   token -> user
                   [ticket ownership check]
```

In this lesson, [store.mjs](./store.mjs) runs as a **third local Node.js process**. The controller provisions randomly generated teaching sessions over local inter-process communication (IPC). Both HTTP replicas ask that process to resolve the session. The store keeps only a hash of each token as the key in its own `Map`, so a dump of the store does not reveal usable credentials. It is a stand-in for Redis or PostgreSQL: its data is lost when it stops, and sessions never expire. Only the controller can create sessions; the HTTP endpoint can only look them up.

Each replica uses the same fixed, read-only two-ticket fixture. A real support-desk service would query a shared PostgreSQL database with owner-scoped SQL, not keep changing ticket records in local memory. Here we isolate the session question without requiring Docker or `pg`.

## 79.3 Handle one request without remembering the last one

Open [identity.mjs](./identity.mjs). Its main function is `resolveTicket(request, dependencies)`. The dependencies supply `readSession(token)` and `readTicket(id)`, so the rule is easy to test without an HTTP server.

First, the function rejects a missing or malformed bearer credential with HTTP **401**. A well-formed credential is **not proof** of a valid session: the handler must ask the session store on each request. The demo uses a bounded HTTP lookup to the store with `AbortSignal.timeout(500)`.

If the token no longer exists, the store returns no session and the handler responds 401. If the store cannot be reached, it responds **503**. Neither case reuses a user from another request. After a valid lookup, the handler checks that `ticket.ownerId === session.userId`. A missing or unowned ticket returns **404**, so callers cannot enumerate another user's ticket IDs.

If the session service replies with an HTTP redirect, do **not** follow it. A redirect could point to a different path or server that returns `{ "userId": "u-1" }`; accepting that 200 would mean trusting an identity that did not come directly from the configured `/session` endpoint. The lookup in [replica.mjs](./replica.mjs) sets `redirect: 'error'`, so either kind of redirect becomes a **503**, with no ticket exposed. Across a real network, this lookup also needs TLS and service authentication. The [redirect test](./session-redirect.test.mjs) checks both kinds of redirect.

## 79.4 Run real processes

Use Node.js 22 or newer. No npm packages, database or network service outside your machine is needed. From the repository root:

```sh
cd chapters/79-stateless-request-handling
node example.mjs
node --test stateless.test.mjs session-redirect.test.mjs
```

The controller starts one shared store and two independent replicas, with ports selected by the operating system on `127.0.0.1`. It generates two random tokens, one for each sample owner, without printing either token. You should see HTTP **200 on both replicas** for the same owner, **404** when another owner requests the first ticket, and **401** when the credential is missing.

It then stops and replaces one replica. The owner still receives HTTP 200 because the session is not tied to the old process. Finally, it stops the shared store. A replica returns HTTP **503**, not the previous user's identity. The controller cleans up its child processes even if an assertion fails. See [example.mjs](./example.mjs), [replica.mjs](./replica.mjs) and [lifecycle.mjs](./lifecycle.mjs).

The last step shows the price: if the shared store disappears, every handler that needs it fails. Production systems respond with redundant stores, bounded retries and sometimes a short-lived cache. A cache keeps revoked sessions alive until its entries expire, so choose that window on purpose.

## 79.5 A dangerous shortcut

A programmer might save `lastSession` in a module variable and reuse it when a lookup fails. That makes one user's identity available to a later request, even when the later token is revoked or belongs to somebody else. [starter.mjs](./starter.mjs) contains that mistake.

The [lab](./lab.md) asks you to remove this fallback while preserving successful owner reads, hiding cross-owner tickets and distinguishing invalid credentials from store failure. Read the [explained solution](./solution.md) only after trying the exercise. Its executable [reference](./solution.mjs) uses no mutable cross-request identity.

```sh
node check.mjs ./answer.mjs  # expected exit 0 after your fix
node check.mjs starter.mjs  # expected exit 1
node check.mjs solution.mjs  # expected exit 0
node check.mjs               # expected exit 2 (usage)
```

## 79.6 What this change does not fix

Moving sessions out of each API process does not automatically solve consistency or security. A shared store must support appropriate expiry, revocation, access control, credentials and failure handling. A production session secret requires a protected transport (typically HTTPS between the client and the API), careful storage and rotation. For cookie-based sessions, the browser also needs suitable `Secure`, `HttpOnly`, `SameSite` and cross-site request protections. The bearer headers here keep the example visible; they are not a recommendation to put tokens in browser storage. [Chapter 49](../49-login-sessions-and-tokens/README.md) covers session expiry, revocation and storage.

## Recap

- Each request establishes its own identity. Never substitute another request's cached user.
- A missing/revoked session yields 401; an unavailable identity dependency yields 503 in this example.
- Permission checks still apply when several replicas share a session store.
- An independent session store makes replicas replaceable, but introduces another resource to operate and protect.

[Previous chapter](../78-replicas-and-load-balancing/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../80-a-bounded-cpu-worker-service/README.md)

## Further reading

- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html): unpredictable session IDs, expiry and server-side storage.
- [Node.js crypto](https://nodejs.org/api/crypto.html): `randomBytes()` and `createHash()`.
- [Node.js global APIs](https://nodejs.org/api/globals.html): `fetch` and `AbortSignal.timeout()`.

[Verification record](../../docs/verification/79-stateless-request-handling.md)

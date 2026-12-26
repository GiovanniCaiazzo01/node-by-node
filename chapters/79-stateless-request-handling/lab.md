# Lab — A revoked session must not become the previous user's session

An API replica receives an opaque session credential. The credential is not the identity: each request must ask the shared session service who currently owns it. The broken [starter.mjs](./starter.mjs) remembers the last successful lookup in a module variable. When the session disappears or the store fails, it reuses that earlier identity.

Edit a copy of `starter.mjs` named `answer.mjs`. Keep its exported `async resolveTicket({ authorization, ticketId }, { readSession, readTicket })` function. Both dependency functions may be asynchronous. Return an object with `status` and `body`.

Your solution must:

1. Require a correctly shaped `Bearer` credential. The checker uses 32-character URL-safe opaque values. Reject missing/malformed credentials with HTTP 401 before consulting the store.
2. Call `readSession(token)` separately for *each* well-formed request. If the store returns no session, return 401. If it throws, return 503. **Never use a previous user's identity.**
3. Read the requested ticket only after successful authentication. Return 404 for a missing ticket or a ticket belonging to another user, rather than revealing its existence.
4. Return HTTP 200 with `{ ticket: { id, title, status } }` for an authorized owner. Do not return the owner ID, session token or store implementation details.
5. If ticket lookup throws, return HTTP 503 without including its exception message.

From this chapter directory, create the copy and run the checker.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs        # expected failure before your fix
node --test stateless.test.mjs      # tests the lesson and real HTTP demo, not your candidate
```

The reference tests check that `starter.mjs` still has its bug, so leave that file intact. The checker verifies that malformed credentials reach neither store and that ticket lookup waits for authentication. It checks failure statuses and excludes private exception text. Choose your own public error wording. After editing `answer.mjs`, run `node check.mjs ./answer.mjs` again and expect exit 0. Compare your approach with [solution.md](./solution.md) and [solution.mjs](./solution.mjs), then run `node check.mjs solution.mjs`.

**Reflect:** Why does a shared session store solve replica-local sessions but create a new dependency? Why is a 503 safer than reusing an identity when the store stops responding?

# Lab — Design a revocable login

Use [tokens.mjs](./tokens.mjs), [auth.mjs](./auth.mjs) and a store implementing `findUser`, `saveSession`, `findActiveSession` and `deleteSession`. Work without Fastify first; the point is to reason about the lifecycle.

1. Implement a small in-memory store in a scratch file. Put a Chapter 48 `scrypt` password verifier under `reader@example.test`, then call `login()` with the correct password.
2. Check that the returned token is 64 hexadecimal digits, is **not** a database key, and does not appear in your stored session records. Only its SHA-256 digest should appear in the store.
3. With `currentUser()`, demonstrate one accepted request, one malformed-header rejection and one expiry rejection at exactly the 15-minute boundary. Use an injected test clock instead of sleeping.
4. Call `logout()`, then show that the identical token no longer authenticates and a second logout does not claim success.

You may model your store after [auth.test.mjs](./auth.test.mjs), but write your own implementation before consulting [the solution](./solution.md). Run `node --test auth.test.mjs` to check the reference contract.

**Explain:** why is a correct token *shape* insufficient after logout? Why does SHA-256 fit a random token here but not a user password? What must change when multiple server replicas serve the same user?

## Extension — Wire the session into HTTP

Copy [starter.mjs](./starter.mjs) to `answer.mjs`. It exports `buildApp({ pool, now })` with three 501 placeholders. Replace them with `POST /auth/login`, `GET /auth/me` and `POST /auth/logout`, using the existing [auth.mjs](./auth.mjs) and [store.mjs](./store.mjs).

Make the client receive a token only after a correct password, and expose only `id` and `email` from `/auth/me`. Return 401 for wrong credentials and for a missing or revoked token, always with a `WWW-Authenticate: Bearer` header; after logout, that same token must not authenticate. Return an empty body with 204 on successful logout. Add a no-store cache header to all three responses. An unknown email must cost the same password work as a wrong password; the existing `login()` already handles that.

From this chapter directory, create the answer file before editing.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
```

Before reading the solution, try `node --test routes.test.mjs` to see the handler-level contract. The tests call the handlers directly rather than through Fastify.

Once you have a **disposable** Chapter 29 PostgreSQL environment, use [the setup commands in this chapter](./README.md#495-put-the-session-behind-three-routes) and run `npm test` against the reference, then `npm run test:starter` against the unchanged starter. Finish `answer.mjs` and run `node check.mjs ./answer.mjs`; it should then pass.

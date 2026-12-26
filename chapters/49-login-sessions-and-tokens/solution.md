# Explained solution — What each decision proves

First, use Chapter 48's `hashPassword()` to seed a test account and provide `findUser(email)`. A wrong password must not create a session, and an unknown email must do the same scrypt work before it is refused. The reference [auth.test.mjs](./auth.test.mjs) demonstrates this contract.

Next, `issueToken()` creates 32 random bytes, formats them as a 64-character bearer value, and derives a separate SHA-256 digest. Save **only the digest**, account ID and absolute expiry. In the in-memory store this means using `session.digest` as the map key rather than `session.token`.

Then `currentUser()` parses exactly one valid `Bearer` header, hashes the token and checks `expiresAt > now`. Comparing only token syntax is insufficient: expiry and revocation are server-side decisions. The injected clock in the test checks both sides of the boundary deterministically.

Finally, `logout()` deletes the digest key. Return success only if one session was removed; subsequent lookups must fail. The order matters: replying success without deletion is not logout.

The [SQL adapter](./store.mjs) performs the same operations with parameters and a foreign key. Because every application instance reads the same database, one deletion revokes the token on all of them.

To inspect the behavior, run:

```sh
node example.mjs
node --test auth.test.mjs
```

Compare your scratch implementation with the small store inside `auth.test.mjs`. Do not copy the reference before attempting the exercise.

## Reference HTTP adapter

The separate executable [app.mjs](./app.mjs) is the reference Fastify application factory. It builds a session store from the caller's `pg` pool and registers the handlers in [routes.mjs](./routes.mjs). Separating route mapping from `auth.mjs` keeps password verification and revocation independent from HTTP response codes.

The login handler maps an invalid input to 400, incorrect credentials to 401 and a successfully issued token to a 200 JSON response. The current-user handler checks the bearer value every time and returns only public fields. The logout handler calls `logout()` on the shared store **before** returning 204. The intentionally broken [unsafe-no-revoke.mjs](./unsafe-no-revoke.mjs) replaces this deletion with a no-op; the old token remains valid even though the endpoint reports success.

Run `node --test routes.test.mjs` to see both the working routes and the broken-revocation counterexample.

The [integration checker](./check.mjs) repeats the lifecycle through Fastify and PostgreSQL: it seeds one account, logs in twice, checks only digests were stored, revokes one session, verifies the other still works, and advances an injected clock to the exact expiration boundary. It refuses to overwrite a pre-existing fixture and drops only the `desk_ch49_lab` schema created by the run.

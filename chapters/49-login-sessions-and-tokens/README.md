# 49. Login, sessions and tokens

A user registered yesterday. Today they want to read their support tickets without sending their password on every request. How does the server recognize them? How can it stop recognizing them after logout?

A **session token** is an unpredictable secret that represents a login. The client sends it on future requests. The server finds a stored session, checks its expiry, and may delete that session at logout. We use an **opaque bearer token**: *opaque* means it carries no readable user information; *bearer* means anyone possessing it can use it. Keep it secret.

This chapter builds on [Chapter 48's password hashing](../48-registration-and-password-security/README.md), [Chapter 47's SQL boundary](../47-postgresql-integration-in-fastify/README.md) and [Chapter 43's validation](../43-runtime-schemas-and-typescript-boundaries/README.md). It answers only who is calling. [Chapter 50](../50-authorization-and-resource-ownership/README.md) decides which tickets that person may access.

## 49.1 Issue a secret, store a digest

Open [tokens.mjs](./tokens.mjs). On login, Node's `randomBytes(32)` creates 32 unpredictable bytes. We encode them as 64 lowercase hexadecimal digits. The token expires 15 minutes after login, and making requests does not extend it.

The database stores `SHA-256(token)`, not the raw token. SHA-256 suits the lookup because our token is already random with 256 bits of entropy. Nobody can guess it from the digest, so someone who copies the table cannot log in with what they find. A human-chosen password is guessable and needs the slow `scrypt` from Chapter 48.

Run the dependency-free example and tests:

```sh
cd chapters/49-login-sessions-and-tokens
node example.mjs
node --test auth.test.mjs
```

The example reports four true properties and an ISO expiration timestamp, without printing the token. The tests exercise issuance, malformed headers, wrong credentials, expiry and logout against an in-memory store.

## 49.2 Connect a login to a stored session

Read [auth.mjs](./auth.mjs). The login operation uses Chapter 48's email normalization and `verifyPassword()` against a stored `scrypt` record. Only after a correct password does it issue a token and ask the store to save its digest, user ID and expiry.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant D as Database
    C->>A: POST /auth/login (email, password)
    A->>D: find user, verify scrypt record
    A->>D: save SHA-256(token), user ID, expiry
    A-->>C: 200 with the raw token
    C->>A: GET /auth/me (Bearer token)
    A->>D: look up SHA-256(token), not expired
    A-->>C: 200 with id and email
    C->>A: POST /auth/logout (Bearer token)
    A->>D: delete SHA-256(token)
    A-->>C: 204, the token no longer works
```

An unknown email and a wrong password both give the same "denied" result. They must also take about the same time. If `login()` returned at once for an unknown email but spent hundreds of milliseconds on scrypt for a real one, a stopwatch would reveal which accounts exist. So for an unknown email it verifies the password against a fixed dummy record and then refuses.

For future requests, the client sends the token in an HTTP header:

```text
Authorization: Bearer <64 lowercase hex digits>
```

The server rejects missing, malformed or ambiguous values and looks up only the token digest. It never accepts a user ID from the client. The [PostgreSQL adapter](./store.mjs) uses parameterized statements to join a digest to a user only when `expires_at` is in the future. The [disposable schema](./schema.sql) links sessions to users with a foreign key. `logout()` deletes the digest. Expired rows stay in the table until something removes them, so a real service also runs a periodic cleanup.

Keep tokens out of URLs and logs, and send them only over HTTPS. Login also needs a limit on attempts, both against guessing and because every attempt costs a scrypt computation. [Chapter 58](../58-rate-limiting-and-identity/README.md) covers that.

## 49.3 Sessions compared with JWTs and cookies

A **JSON Web Token (JWT)** is a structured token that can carry claims, often protected by a signature. A verified, unexpired signed JWT may be checked without contacting a session database. But signing does not encrypt the claims, and logout does not automatically invalidate tokens already issued. Immediate revocation commonly needs additional server-side state, short lifetimes or a denylist. JWT verification also requires careful algorithms, signing keys, audience, issuer and expiry checks. Use a maintained library for that; never write the verification yourself.

A **cookie** is a browser transport mechanism, not a replacement for the server's session model. A browser session-cookie deployment needs `HttpOnly`, `Secure` and an appropriate `SameSite` policy, plus cross-site request forgery defenses for its flows. Bearer headers are not sent automatically, which avoids cross-site request forgery. The cost is that page JavaScript must hold the token, so an injected script can steal it. An `HttpOnly` cookie keeps the token out of JavaScript's reach. For a browser application, that is usually the better default.

Our opaque server-side session costs a lookup and shared state across replicas. In return, deleting one row revokes one login immediately, and deleting all of a user's rows signs them out everywhere, for example after a password change.

## 49.4 Practice the token lifecycle

The first part of the [lab](./lab.md) needs no framework and no database: write a small session store and follow one token from login to logout. Try it before reading the [solution](./solution.md). The next section puts the same functions behind HTTP.

## 49.5 Put the session behind three routes

The same login operation can serve an HTTP client. The [Fastify route adapter](./routes.mjs) registers three endpoints. `POST /auth/login` accepts an email and password in JSON. Success is 200 with the token and its expiry. Bad input, including malformed JSON, yields 400. A wrong password or unknown email yields 401. The JSON Schema validates the transport shape; `login()` checks normalized identity and the password record.

`GET /auth/me` accepts the single `Authorization: Bearer ...` header described above. It returns only the current user's ID and email. Missing, expired, forged and revoked tokens receive 401. `POST /auth/logout` checks that a session exists, deletes its digest and answers with 204 (no response body). Repeating the request with the same token returns 401. Another API might reasonably answer 204 to a repeated logout. HTTP requires every 401 to name an authentication scheme in a [`WWW-Authenticate` header](https://www.rfc-editor.org/rfc/rfc9110#section-15.5.2), so all three routes send `WWW-Authenticate: Bearer`, including a failed login.

In [app.mjs](./app.mjs), a caller supplies a `pg` pool. The caller owns that pool and closes it. Fastify's default validator removes unexpected body fields; Chapter 50 shows how to reject them instead. Unexpected errors become a generic 500 response. All three routes send `Cache-Control: no-store`, so browsers and proxies do not keep copies of tokens or identity details.

Try the extra offline route tests without installing anything:

```sh
node --test routes.test.mjs
```

These call the handler functions directly through a small stand-in for Fastify, so they skip real routing and validation. The [unsafe candidate](./unsafe-no-revoke.mjs) returns 204 without deleting anything, which is why a logout test must try the token again. The [integration checker](./check.mjs) runs the same session lifecycle through Fastify and PostgreSQL. From this chapter directory, use the disposable [Chapter 29 database](../29-postgresql-in-a-disposable-local-environment/README.md) and keep its password in `DESK_PG_PASSWORD`.

```sh
npm ci
npm run test:offline
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk
export PGPASSWORD="$DESK_PG_PASSWORD"
npm test
npm run test:starter
npm run test:unsafe
```

The reference should pass. The unchanged starter fails with HTTP 501, and the unsafe candidate fails because its token still works after logout.

The checker prints `PASS` after cleanup. Exit code `1` means a failed assertion or cleanup. Exit code `2` means a setup problem: missing dependencies, an unavailable database or a leftover lab schema. It removes only the `desk_ch49_lab` schema it created.

**Recap:** a successful password check creates a new random bearer token. Store its digest and expiry, check a session on each request, and delete it on logout. JWTs avoid the lookup but make immediate revocation harder.

[Previous chapter](../48-registration-and-password-security/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../50-authorization-and-resource-ownership/README.md)

## Further reading

- [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html): token entropy, expiry and cookie attributes.
- [OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html): generic errors, timing and attempt limits.
- [OWASP JSON Web Token](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html): common JWT mistakes and revocation.
- [Node.js Crypto](https://nodejs.org/api/crypto.html): `randomBytes` and `createHash`.

[Verification record](../../docs/verification/49-login-sessions-and-tokens.md)

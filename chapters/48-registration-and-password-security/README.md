# 48. Registration and password security

Two people try to create a support-desk account with the same email address at almost the same time. Which account should exist afterwards? And if someone copies the user table, can they read everyone's passwords? These are two separate problems: **password storage** and **database uniqueness**. We need to handle both.

This chapter adds `POST /users/register` to a small Fastify application. [Chapter 49](../49-login-sessions-and-tokens/README.md) covers login and sessions; [Chapter 50](../50-authorization-and-resource-ownership/README.md) covers authorization. We build on [password-hashing concepts in Chapter 16](../16-cryptography-for-applications/README.md), [PostgreSQL uniqueness in Chapter 31](../31-types-constraints-and-null/README.md), and the [Fastify/database boundary in Chapter 47](../47-postgresql-integration-in-fastify/README.md).

## 48.1 Never store the password itself

A password is a secret supplied by the user. A normal SHA-256 hash is fast, which makes large-scale guessing easier after a database leak. Instead, use a **password hashing function** that deliberately costs memory and computation. A **salt** is a new, random value for each password. It prevents accounts sharing a password from sharing the same stored hash.

Node.js provides asynchronous `scrypt()` in `node:crypto`. Here we use `N = 131072`, `r = 8`, `p = 1`, 16 random salt bytes and 64 derived-key bytes, following one of OWASP's published scrypt minimum profiles. `maxmem` is explicitly raised to 256 MiB because Node's default limit is too small for this work factor. Each hash therefore needs about 128 MiB of memory while it runs.

OWASP recommends Argon2id first and scrypt when Argon2id is unavailable. Node.js added [`crypto.argon2()`](https://nodejs.org/api/crypto.html#cryptoargon2algorithm-parameters-callback) in version 24.7. This course supports Node.js 22, so it uses scrypt. If you target only newer versions, prefer Argon2id.

Open [password.mjs](./password.mjs). It stores a self-describing record:

```text
scrypt-v1$131072$8$1$<16-byte salt in hex>$<64-byte derived key in hex>
```

The record contains no plaintext password. The prefix identifies this exercise's own encoding, so a later version can use different parameters. The verifier accepts only this exact format and fixed parameters, then uses `timingSafeEqual()` to compare derived keys. A tampered record cannot request arbitrary scrypt work factors.

The helper requires at least 12 characters and at most 256 UTF-8 bytes. It never trims or changes a password: spaces are part of the secret. For a password that is the only login factor, [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html) now requires at least 15 characters and a check against a list of common and leaked passwords. This lab has neither, so add both before accepting real users.

Run the dependency-free demonstration:

```sh
cd chapters/48-registration-and-password-security
node example.mjs
node --test password.test.mjs
```

Expected demonstration lines are `Record uses scrypt: true`, `Correct password accepted: true` and `Wrong password rejected: true`. The tests also cover fresh salts and malformed records. Never log a real password or its stored record. Chapter 49 uses `verifyPassword()` to build the login.

## 48.2 Validate before spending expensive CPU and memory

Open [registration.mjs](./registration.mjs). Before hashing, `normalizeEmail()` checks the email shape, and `acceptablePassword()` checks the secret's byte length. This application accepts only a narrow ASCII email format and lowercases the whole address. That is our own rule; a public product has to decide how to treat other valid addresses.

The two password limits use different units because they answer different questions. Characters say something about how hard a password is to guess: three emoji fill 12 bytes but are only three characters. Bytes say how much untrusted input we process.

`hashPassword()` runs scrypt on libuv's worker pool, so the JavaScript thread stays free. The cost does not disappear: with the default four pool threads, four simultaneous registrations hold about 512 MiB. An internet-facing service must limit how many hashes it starts. [Chapter 58](../58-rate-limiting-and-identity/README.md) covers rate limiting.

## 48.3 The database decides which concurrent registration wins

Imagine both requests do this:

```text
A: SELECT email (not found)
B: SELECT email (not found)
A: INSERT user
B: INSERT user
```

Checking for an existing email *before* inserting does not reserve that email. Both lookups can say “not found.” In [schema.sql](./schema.sql), a PostgreSQL `UNIQUE` constraint on `users.email` makes duplicates impossible at the database boundary. [registration.mjs](./registration.mjs) uses one parameterized statement:

```sql
INSERT INTO desk_ch48_lab.users (email, password_hash)
VALUES ($1, $2)
ON CONFLICT (email) DO NOTHING
RETURNING id, email;
```

One insert can return the new public user; a conflicting insert returns no row. Even when requests overlap, the unique index arbitrates the conflict. Our API chooses **201 Created** for a new account and **409 Conflict** for an existing canonical email. That conflict is easy to test, but it also tells anyone whether an address has an account. A public product often returns the same generic answer in both cases and continues by email.

`RETURNING` leaves out the password hash, and the [Fastify response schema](./app.mjs) allows only `id` and `email`. Selecting the right columns is the real protection; the schema catches a mistake.

## 48.4 Test behavior, not just a 201 status

The [integration checker](./check.mjs) uses `app.inject()` and the disposable Chapter 29 PostgreSQL 18 database. It submits a normal registration, then reads the database to prove the stored value is a salted scrypt record. It checks correct/wrong password verification, duplicate normalization, invalid input, and two concurrent attempts for the same email. Exactly one concurrent request should return 201; the other should return 409. The database must contain exactly one row for that email.

[unsafe-plaintext.mjs](./unsafe-plaintext.mjs) returns a reasonable 201 and uses the unique constraint, but stores the plaintext password in `password_hash`. Only a look at the stored row reveals it. The unchanged [starter](./starter.mjs) returns 501.

From this chapter's directory, with the disposable PostgreSQL running:

```sh
npm ci
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk
export PGPASSWORD="$DESK_PG_PASSWORD"
npm run test:offline
npm test
npm run test:starter
npm run test:unsafe
```

The checker prints `PASS` after cleanup. Exit code `1` means a failed assertion or cleanup. Exit code `2` means a setup problem: missing dependencies, an unavailable database or a leftover lab schema. It rejects other connection settings and removes only the `desk_ch48_lab` schema it created.

Now do the [independent lab](./lab.md), then compare [solution.md](./solution.md) and [solution.mjs](./solution.mjs). To test `answer.mjs`, run `node check.mjs ./answer.mjs` with the same disposable database variables.

**Recap:** password hashing slows down offline guessing; unique random salts separate stored verifiers; a database UNIQUE constraint, not a read-before-write check, resolves concurrent registration; API replies must not expose secrets.

[Previous chapter](../47-postgresql-integration-in-fastify/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../49-login-sessions-and-tokens/README.md)

## Further reading

- [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html): algorithm order and scrypt profiles.
- [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html): password length and blocklist requirements.
- [Node.js Crypto](https://nodejs.org/api/crypto.html): `scrypt`, `argon2`, `randomBytes` and `timingSafeEqual`.
- [PostgreSQL 18 INSERT](https://www.postgresql.org/docs/18/sql-insert.html): `ON CONFLICT` and `RETURNING`.

[Verification record](../../docs/verification/48-registration-and-password-security.md)

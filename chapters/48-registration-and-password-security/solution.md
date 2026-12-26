# Explained solution: one insert, no recoverable password

[solution.mjs](./solution.mjs) exports the application factory from [app.mjs](./app.mjs). Keeping input normalization and SQL in [registration.mjs](./registration.mjs), with password hashing in [password.mjs](./password.mjs), makes the responsibilities visible without inventing an abstraction for each line.

**First, validate and normalize.** The narrow ASCII address policy returns a canonical lowercase address, while `acceptablePassword` enforces a minimum number of characters and a maximum number of bytes. We never trim the password. The Fastify body schema catches common malformed requests; the service validates again because it can also be called directly.

**Second, hash before the insert.** `hashPassword()` makes a fresh 16-byte salt, derives a 64-byte key with asynchronous scrypt and stores a versioned record. Unlike `createHash('sha256')`, scrypt deliberately consumes time and memory. Do not reduce the work factors silently to make a benchmark faster. The helper accepts only its own fixed encoding during verification. To raise the cost later, support both versions and rehash each user's password after their next successful login.

**Third, let PostgreSQL arbitrate.** The table has `email UNIQUE`. The query uses `ON CONFLICT (email) DO NOTHING RETURNING id, email`. A returned row means created; no returned row means duplicate. A preceding `SELECT` can improve messaging or skip work, but it cannot replace the unique index and conflict handling under concurrent requests.

**Fourth, shape the response.** The route returns 201 with public fields only, 400 for invalid input, and 409 for a conflict. Unexpected failures go to `request.log.error` and the client gets a generic 500. Fastify's logger is off here, so nothing is printed. Before you enable it, remember that a PostgreSQL error can carry row values in its `detail` field, and here a row includes the password hash. Log the error code rather than the whole object. The pool is owned and closed by the caller that supplied it, not by the injected app factory.

**The unsafe candidate** inserts `request.body.password` directly. It can pass a simplistic HTTP 201 test, yet a stolen database now reveals the secret. The reference checker reads the stored value and verifies the format, correct password, wrong password, and salt independence.

Passing the lab does not make the endpoint ready for the public internet. It still needs email verification, rate limits, a decision about account enumeration, TLS, password recovery and a measured limit on concurrent hashes.

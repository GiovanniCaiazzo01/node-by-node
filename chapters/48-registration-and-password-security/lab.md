# Lab: register an account without storing its password

A new support-desk user sends an email and password. Build a `POST /users/register` route that inserts one account and returns public data only. Another request using the same normalized email must not create another account, including when two requests race.

Work in a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. Keep the exported `buildApp({ pool })` factory and the supplied pool; **the checker owns the pool**. Use [password.mjs](./password.mjs) for hashing and [registration.mjs](./registration.mjs) for validation and the atomic insert, or write an equivalent clear implementation. Do not rewrite or relax [schema.sql](./schema.sql) or [check.mjs](./check.mjs).

Acceptance criteria:

1. `POST /users/register` with a valid ASCII email and a password of at least 12 characters and at most 256 UTF-8 bytes returns **201** and only `id` and canonical `email`.
2. Validation rejects missing, malformed or too-short inputs with **400**, without adding a row.
3. Two requests for the same normalized email create **one row**; a duplicate returns **409**. Concurrent requests must yield one 201 and one 409, not two accounts or an unhandled 500.
4. Stored passwords use independent random salts and the scrypt parameters from the lesson. Neither the plaintext password nor `password_hash` appears in the public response.
5. No registration attempt reads another user's tickets or assumes that registration logs the user in. Unexpected SQL errors must not expose internal messages to the HTTP caller.

From this chapter directory, create the answer file before editing.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
```

First run `node --test password.test.mjs`. After starting **only the disposable Chapter 29 database**, install dependencies and run `node check.mjs ./answer.mjs`. The copied starter is expected to fail at first. Your completed answer should pass. Run `npm run test:unsafe` to see why status codes alone are not enough.

Before opening the solution, answer: Why can both SELECT checks miss the concurrent insert? Why is an explicit unique constraint stronger than an in-process Map? What can someone infer from a 409 duplicate response? How might repeated expensive scrypt requests overload a small service?

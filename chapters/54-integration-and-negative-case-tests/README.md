# 54. Integration and negative-case tests

A ticket owner can read their ticket, and an administrator can change its status. Both features passed tests in earlier chapters. But do they still agree when they work on **the same ticket**? A test for each function in isolation cannot answer that question.

In this chapter, you will test two real Support Desk service modules together. You will also check that a rejected action leaves the data unchanged. The first exercise runs in memory, so the reasoning is easy to follow. The second repeats it through Fastify and PostgreSQL.

## 54.1 What makes this an integration test?

A **unit test** checks one small piece of behavior with its dependencies isolated. An **integration test** checks a boundary between pieces that must cooperate. Here the two pieces are the owner CRUD service from [Chapter 51](../51-support-desk-crud/README.md) and the administrative workflow from [Chapter 52](../52-administrative-workflows/README.md).

Both use a *repository*: an object that reads and writes tickets. [desk-fixture.mjs](./desk-fixture.mjs) supplies one disposable repository with the methods both services expect. Both services therefore see the same state during a test. The fixture also supplies principals that count as already authenticated.

## 54.2 Start with an observable interaction

From this directory, using Node.js 22 or newer:

```sh
node example.mjs
```

Expected output:

```text
Owner: ok
Other owner: not_found
Admin change: ok
Stale change: conflict
Owner now sees: in_progress
```

The owner and administrator use different service functions but one repository. The second status update carries an outdated `expectedStatus`, so the repository refuses to change the record. The final owner read observes the first administrator's change. The key check is not merely the `conflict` label: the ticket must still have the right status.

## 54.3 A negative test needs a state assertion

A *negative case* asks what happens with invalid input, missing permissions or stale state. Consider a user who tries to edit another person's ticket. Checking only `kind === 'not_found'` is not enough. A broken implementation might return the right error after modifying the ticket.

The second test in [integration.test.mjs](./integration.test.mjs) first saves a snapshot, then attempts an unauthorized read, edit and delete, and finally compares the whole repository to that snapshot:

```js
const before = repo.snapshot();
assert.equal((await editTicket(repo, bob, 10,
  { title: 'Stolen ticket' })).kind, 'not_found');
assert.deepEqual(repo.snapshot(), before);
```

Other tests check forged owner IDs, insufficient administrative privileges, stale status changes and private fields leaking into responses.

## 54.4 Make every test start clean

A **fixture** is controlled starting data. `makeDesk()` creates new ticket rows and a new ID counter on every call. Each test calls it independently. One test can delete ticket 10 without making the next test fail or pass accidentally.

Avoid a single mutable repository shared across the entire test file. Otherwise a test may depend on execution order. A fresh in-memory fixture is cheap; a real database needs a deliberate setup and cleanup strategy. For PostgreSQL, an individual transaction can be rolled back to undo changes, but only work on that **same connection** belongs to that transaction. An HTTP app with its own connection pool does not take part in the test client's transaction, so section 54.6 uses a separate schema instead.

## 54.5 Run the positive and negative cases

```sh
node --test integration.test.mjs
node --test starter.test.mjs
```

The reference suite checks nine behaviors using real Chapter 51–52 service functions. It covers success and refusal, including absence of side effects. The starter has one happy-path check and leaves the more valuable negative cases to you. See the independent [lab](./lab.md), then compare your work with the [explained solution](./solution.md).

These tests are quick enough to run on every save. They say nothing about HTTP status codes, SQL or concurrent clients. That takes another layer.

## 54.6 Test both HTTP boundaries against one database

Do the owner routes and administrator routes still agree when they use real SQL?

[app.mjs](./app.mjs) registers the existing Chapter 51 CRUD and Chapter 52 administrative route modules on one Fastify instance. [sql.mjs](./sql.mjs) implements both repository interfaces against one isolated `desk_ch54_lab` schema. The routes and rules are the originals. Only the SQL adapter is new, because the earlier ones each use their own schema.

The checker, [check-http.mjs](./check-http.mjs), uses `app.inject()`: requests pass through Fastify's HTTP handling without opening a listening port. The checker creates accounts, session digests and tickets in its own [schema.sql](./schema.sql) fixture. It then:

- Confirms 401 for missing or invalid bearer tokens and 403 for a normal user using an administrator route.
- Confirms 404 for cross-owner reads, edits and deletes, even with forged role/owner headers.
- Compares the stored ticket rows before and after denied actions to check for hidden writes.
- Creates a ticket through the owner route, finds it in the administrator queue, changes its status and reads that change back through the owner route.
- Sends two administrator updates with the same old status. The conditional SQL update should allow one 200 response and one 409 response; the stored status must be `resolved`.
- Confirms private notes stay out of public responses, a database role downgrade takes effect, and expired sessions become invalid.

Start the disposable PostgreSQL 18 instance from [Chapter 29](../29-postgresql-in-a-disposable-local-environment/README.md). From this chapter directory:

```sh
npm ci --ignore-scripts
npm run test:offline
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk
export PGPASSWORD="$DESK_PG_PASSWORD"
npm test
```

The checker prints `PASS` after cleanup. Exit code `1` means a failed assertion or cleanup. Exit code `2` means a setup problem: missing dependencies, an unavailable database or a leftover lab schema. It removes only the `desk_ch54_lab` schema it created and confirms that it is gone.

Why not wrap the whole checker in a `BEGIN` followed by `ROLLBACK`? The Fastify routes call `pool.query()`, which can use different connections. A transaction opened by the test client would not include their writes. A separate schema that the test creates and drops avoids the problem.

## 54.7 Review

When reviewing a failing request, ask two questions: *What response did the caller see?* and *What happened to the state?* The second question often reveals the more serious defect. Then ask whether the test begins from data it created itself.

**Recap:** integration tests follow behavior across boundaries. A negative test checks the stored state as well as the error. In-memory tests are fast; HTTP and database tests catch what they cannot see.

[Previous chapter](../53-openapi-and-contract-first-thinking/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../55-security-review-and-ci-gates/README.md)

## Further reading

- [Node.js test runner](https://nodejs.org/api/test.html): `node:test` and `node --test`.
- [Fastify Testing](https://fastify.dev/docs/latest/Guides/Testing/): `app.inject()`.
- [node-postgres transactions](https://node-postgres.com/features/transactions): one client per transaction.
- [PostgreSQL 18 schemas](https://www.postgresql.org/docs/18/ddl-schemas.html): namespaces inside one database.

[Verification record](../../docs/verification/54-integration-and-negative-case-tests.md)

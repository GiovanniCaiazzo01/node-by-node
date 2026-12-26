# Explained solution — commit the state and the intent together

[solution.mjs](./solution.mjs) contains just one transaction:

```js
export function createWriter(db) {
  return change => db.transaction(tx => {
    tx.updateTicket(change);
    return tx.insertIntent(change);
  });
}
```

The first statement changes only the **staged** ticket. The second stages the intent. If validation or insertion throws, the teaching database does not publish either staged map. If both succeed, the transaction publishes both at once. Returning the event ID lets the caller correlate the accepted change with the recorded work.

The [starter](./starter.mjs) is wrong because it commits the ticket *before* attempting the intent. If the second transaction throws, the first cannot be rolled back afterward. This is the local version of the same failure window between committing PostgreSQL and calling Redis.

What about calling `queue.add()` inside the callback? If the commit then fails, the job is already in Redis and nothing removes it. The worker would announce a change that never happened.

A real PostgreSQL version also needs authorization, one checked-out client, `ROLLBACK` handling and a relay that can recover after a crash. [Chapter 61](../61-retries-idempotency-and-dead-letters/README.md) explains why the consumer still needs idempotency when a relay retries.

Run `node check.mjs solution.mjs` and `node --test outbox.test.mjs` to check it.

## Why the optional PostgreSQL checks work

[pg-example.sql](./pg-example.sql) commits one ticket update and one outbox event together. After the commit, it queries the tables: the ticket is `resolved`, and exactly one event is pending.

A second transaction contains a PL/pgSQL block with an `EXCEPTION WHEN unique_violation` handler. When a duplicate event ID makes the insert fail, PostgreSQL rolls back both statements **inside that block**; the preceding ticket value remains `resolved`. PostgreSQL implements the exception block as a subtransaction, which is why the outer transaction can still commit.

The broken [pg-unsafe.sql](./pg-unsafe.sql) commits the ticket update first, catches a later constraint rejection, then raises `CH62_UNSAFE_DUAL_WRITE_WITHOUT_INTENT` when the ticket has changed without an intent. The checker accepts only that specific failure. No later statement can undo the first `COMMIT`; at best, a new transaction could change the ticket back.

If the live checker reports `SETUP`, check that the disposable database is running. If it reports `FAIL`, use `VERIFY_SQL_DEBUG=1 sh verify-live.sh` to inspect the SQL error or the assertion output. The [capstone](../../capstone/README.md) tests a persistent relay separately.

## Extension answer — rejecting a callback is not handling its Promise

An `async` function starts executing when it is called and immediately returns a Promise. In this model, `transaction(work)` sees that return value, refuses to commit the staged maps and throws a synchronous `TypeError`. The caller's `try/catch` handles that **synchronous** error only.

The callback may resume after its `await` and reject its Promise. If nobody handles that second rejection, Node.js exits with code 1 even though the `TypeError` was caught. The model therefore calls `Promise.resolve(result).catch(() => {})` before it throws. The transaction still does not commit. The test runs a child process with `--unhandled-rejections=strict` so that a missing handler would fail it.

This guard cannot cancel the already started callback. If it sends a request, starts a timer or changes an external system, those effects may still happen. With real PostgreSQL the callback can be async: the transaction helper awaits it, then sends `COMMIT` or `ROLLBACK` on the same client.

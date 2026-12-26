# Lab — a failed intent must undo the ticket change

The starter changes ticket 12 in one transaction and writes its notification intent in a second transaction. It works when both succeed, but leaves an invisible notification gap when the second write fails.

From this chapter directory, copy `starter.mjs` to `my-writer.mjs`. Keep its export:

```js
export function createWriter(db) {
  return change => { /* your implementation */ };
}
```

Use only the transaction interface in [outbox.mjs](./outbox.mjs). The writer receives `{ ownerId: 7, ticketId: 12, status: 'resolved' }` from a *trusted server context*. Call `tx.updateTicket(change)` and `tx.insertIntent(change)` in **one** `db.transaction` callback, returning the event ID. Do not enqueue a job inside the callback.

Acceptance criteria: on success, ticket 12 is `resolved` and exactly one pending intent exists; with a deliberately failing outbox insert, the writer throws, ticket 12 remains `open`, and no event is pending. An unauthorized owner or invalid status must leave both unchanged.

```sh
test -e my-writer.mjs || cp starter.mjs my-writer.mjs
node check.mjs starter.mjs   # expected failure because it uses two transactions
node check.mjs my-writer.mjs # expected pass after implementation
node --test outbox.test.mjs
```

Only after trying the lab, read [solution.md](./solution.md). Think about why placing `queue.add()` inside the callback would *not* make the external Redis write part of PostgreSQL's commit.

## Optional live database observation

After completing the JavaScript writer, start Chapter 29's disposable PostgreSQL 18 database and run `sh verify-live.sh` from this directory. Before running it, predict all three positive assertions and why the [unsafe SQL](./pg-unsafe.sql) must be rejected.

The [positive SQL](./pg-example.sql) checks a committed ticket and intent, the rollback of a failed outbox insertion inside a PostgreSQL exception block, and an owner-scoped update affecting zero rows. The unsafe SQL intentionally commits the ticket **before** an invalid insert. Explain why a later transaction cannot undo that earlier commit. Then compare your answer with [the explanation](./solution.md).

The script exits 0 only if the first file succeeds and the unsafe one fails with `CH62_UNSAFE_DUAL_WRITE_WITHOUT_INTENT`. Exit 2 means the database was unavailable, so it tells you nothing about your predictions.

## Extension — one caught error, one rejected Promise

Before running [async-boundary.mjs](./async-boundary.mjs), predict what happens when the transaction callback is mistakenly declared `async` and throws *after* an `await`. Does the surrounding `try/catch` catch the later rejection? Does the model commit the staged ticket? What could happen if the model simply threw `TypeError` without handling the discarded Promise?

Run `node async-boundary.mjs` and `node --test outbox.test.mjs`. Explain why handling the rejected Promise keeps the process alive but does not stop work the callback already started. How does a real node-postgres transaction differ? Then read the [explanation](./solution.md#extension-answer--rejecting-a-callback-is-not-handling-its-promise).

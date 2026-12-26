# 62. The dual-write problem and outbox

A support-desk administrator resolves ticket 12. PostgreSQL saves the new status, but Redis is briefly unavailable. The API returns an error before adding the notification job. **The ticket changed, yet no worker will know it should send an email.** How can we avoid losing the *intent* to notify?

[Chapter 60](../60-bullmq-and-durable-job-queues/README.md) introduced a queue. [Chapter 61](../61-retries-idempotency-and-dead-letters/README.md) introduced duplicate effects and stable event IDs. Now we connect a database change to the request for background work.

## 62.1 Why two successful `await`s are not one transaction

This sequence has a failure window:

```js
await updateTicketInPostgres(ticketId, 'resolved');
await queue.add('ticket-status-email', job);
```

The database update may commit, and then the queue call may fail. Reversing the calls does not help: a worker might act on a ticket change that PostgreSQL later rejects. A PostgreSQL transaction cannot commit or roll back a Redis operation. This is the **dual-write problem**: one business action changes two independent systems.

An **outbox** is a small table in the *same database* as the tickets. The request writes the ticket update and an outbox row in one PostgreSQL transaction. If either write fails, both roll back. A separate **relay** then reads the committed outbox rows and adds them to the queue. If Redis is down, delivery is late, but the intent is not lost.

```mermaid
flowchart LR
  H["HTTP handler"] --> T
  subgraph T["one PostgreSQL transaction"]
    U["update ticket"] --> O["insert outbox row"]
  end
  T -->|"committed rows"| R["relay"]
  R -->|"1. add job"| Q["BullMQ / Redis"]
  R -->|"2. mark row published"| T
  Q --> W["worker"]
```

## 62.2 One short, synchronous teaching model

Run from this directory with Node.js 22 or newer:

```sh
node example.mjs
node --test outbox.test.mjs
```

Expected example output:

```text
committed: resolved, pending: 1
interrupted: relay stopped after enqueue, pending: 1
replayed: 2 enqueue calls, 1 event ID: evt-00000001
final pending: 0
```

[The in-memory database](./outbox.mjs) works on staged copies of a ticket map and an outbox map. It publishes both only if the transaction callback returns without an error. [The writer](./solution.mjs) updates ticket 12 and inserts the event in one transaction. The event carries the owner ID, ticket ID, status and a stable `eventId`, but no private notes or session tokens.

The example interrupts the relay *after* the queue accepts an event but *before* the relay marks the row published. The next pass sends the event again with the same `eventId`. A real relay can crash at the same point, so the destination must still recognize repeats, as in Chapter 61. Passing `jobId: eventId` lets BullMQ ignore the second `add()` while the first job still exists.

### A rejected callback can fail again later

The model accepts only **synchronous** transaction callbacks. What if someone passes an `async` one? It returns a Promise, so the model can refuse it by throwing a `TypeError`. That is not enough. The callback has already started, and its Promise may reject later, after the caller has caught the `TypeError`. By default, Node.js terminates the process on an unhandled rejection.

Run this separate demonstration:

```sh
node async-boundary.mjs
```

Expected output:

```text
rejected callback: async transaction unsupported in teaching model
unchanged ticket: open, pending: 0
```

The model attaches a rejection handler to the discarded Promise before it throws, so the second error is observed. It cannot cancel the callback or undo anything the callback already did.

A real `pg` transaction is asynchronous. You check out one client and `await` each statement between `BEGIN` and `COMMIT`, with a `ROLLBACK` on error.

## 62.3 What the PostgreSQL version needs

Inside one transaction on one `pg` client, the handler updates the authorized ticket and inserts the intent. This is a sketch; each numbered placeholder is a bound parameter:

```sql
BEGIN;
UPDATE tickets SET status = $1 WHERE id = $2 RETURNING id, owner_id;
-- If there is no authorized/expected row, ROLLBACK rather than insert.
INSERT INTO outbox_events (event_id, ticket_id, owner_id, status)
VALUES ($3, $2, $4, $1);
COMMIT;
```

Three details matter:

- Use the same checked-out client for every statement. Separate `pool.query()` calls can run on different connections, outside the transaction.
- Put the authorization and status-transition rules in the `UPDATE` condition, and check that it changed a row.
- Generate the event ID on the server.

The relay claims a small batch of unpublished rows, often with `FOR UPDATE SKIP LOCKED` so that several relays do not pick the same rows. It should commit that claim before calling Redis, because a slow network call would otherwise hold a database transaction open. A claim therefore needs an expiry, so that another relay can take over after a crash.

Select rows by their unpublished state, not by "ID greater than the last one I saw". PostgreSQL assigns sequence values before commit, so a transaction with a lower ID can commit *after* one with a higher ID. A relay that only remembers the highest ID would skip that row forever.

**The relay still performs a dual write.** It adds the job to Redis, then marks the row in PostgreSQL. If it crashes in between, the event is sent again. An outbox gives you **at-least-once** delivery as long as a relay eventually runs. Two events for one ticket can also arrive out of order, so include a version or timestamp if order matters.

You can avoid the relay when the queue itself lives in PostgreSQL. Libraries such as pg-boss and Graphile Worker can insert a job in the same transaction as the ticket update. The outbox is for work that has to leave the database.

## 62.4 Observe the boundary in disposable PostgreSQL

The [PostgreSQL example](./pg-example.sql) shows the same boundary with real transactions on temporary tables. First it commits a ticket update and an outbox row together. Next, a duplicate event ID raises a `unique_violation` inside a PL/pgSQL exception block. PostgreSQL rolls back everything that block changed, including its ticket update. Finally, an update for the wrong owner affects zero rows.

The [unsafe example](./pg-unsafe.sql) commits the ticket first, then attempts an invalid outbox insert. The insert fails, and the earlier commit stays.

Run both against Chapter 29's disposable PostgreSQL 18 server:

```sh
# From chapters/62-the-dual-write-problem-and-outbox/
sh verify-live.sh
```

The script passes only if the first file prints its three markers and the second fails for the expected reason. Exit 1 means a SQL or assertion failure. Exit 2 means the database session could not run to completion. To see the details, use `VERIFY_SQL_DEBUG=1 sh verify-live.sh`.

The [local capstone](../../capstone/README.md) goes further, with persistent outbox rows, competing relays and a crash between adding the job and recording it.

## 62.5 Lab: keep both changes in one commit

Read [lab.md](./lab.md) and implement `createWriter(db)`. The [starter](./starter.mjs) calls `db.transaction()` twice. The checker requires one transaction, then makes the outbox insert fail and verifies that the ticket stays `open`.

```sh
node check.mjs starter.mjs   # expected failure because it uses two transactions
node check.mjs solution.mjs  # expected PASS
```

Compare your approach with [the explained solution](./solution.md).

**Recap:** commit the business change and its notification intent together, then publish the intent from a relay. The relay can repeat an event after a crash, so keep the event ID stable and the consumer idempotent.

[Previous chapter](../61-retries-idempotency-and-dead-letters/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../63-multipart-uploads-and-streaming-safety/README.md)

## Further reading

- [Transactional outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html): AWS's description, with alternatives.
- [PostgreSQL `SELECT`: the locking clause](https://www.postgresql.org/docs/18/sql-select.html#SQL-FOR-UPDATE-SHARE): `FOR UPDATE` and `SKIP LOCKED`.
- [node-postgres transactions](https://node-postgres.com/features/transactions): why one client is required.
- [PL/pgSQL error trapping](https://www.postgresql.org/docs/18/plpgsql-control-structures.html#PLPGSQL-ERROR-TRAPPING): how exception blocks roll back.

[Verification record](../../docs/verification/62-the-dual-write-problem-and-outbox.md)

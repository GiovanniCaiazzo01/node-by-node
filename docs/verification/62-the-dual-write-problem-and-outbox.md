# Verification record: 62. The dual-write problem and outbox

Dated evidence for [the lesson](../../chapters/62-the-dual-write-problem-and-outbox/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary documentation reviewed **2026-11-13**: [PostgreSQL 18 transactions](https://www.postgresql.org/docs/18/sql-begin.html), [PostgreSQL 18 row locking and `SKIP LOCKED`](https://www.postgresql.org/docs/18/sql-select.html), [node-postgres transactions](https://node-postgres.com/features/transactions), [AWS transactional outbox guidance](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html), [BullMQ custom job IDs](https://docs.bullmq.io/guide/jobs/job-ids), and [Node.js test runner](https://nodejs.org/api/test.html). The seeded ticket, event IDs, in-memory transaction model, relay hook, and fields are course design choices.

Additional PostgreSQL 18 references checked **2026-11-16**: [temporary table lifetime](https://www.postgresql.org/docs/18/sql-createtable.html), [exception-block rollback](https://www.postgresql.org/docs/18/plpgsql-control-structures.html), and [unique constraints](https://www.postgresql.org/docs/18/ddl-constraints.html). The writing pass had only the offline model check at that point.

Node.js `v22.16.0` [process unhandled-rejection behavior](https://nodejs.org/download/release/v22.16.0/docs/api/process.html), [test runner](https://nodejs.org/download/release/v22.16.0/docs/api/test.html), and [Promise rejection handlers](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/catch) were rechecked **2026-11-16** for the synchronous callback guard. The real process-level regression reproduced an exit 1 on the original model and passed after the fix. This is not a PostgreSQL result.

**Local verification, 2026-11-28:** Both real PostgreSQL checks passed. They exercised atomicity and rollback with temporary tables. The persistent relay also passed the capstone recovery check. See [commands and environment](../LOCAL-VERIFICATION.md#verified-persistent-outbox-and-process-recovery).

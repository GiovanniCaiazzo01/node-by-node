# Verification record: 86. Design the final support desk

Dated evidence for [the lesson](../../chapters/86-design-the-final-support-desk/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

**Primary sources reviewed 2026-11-14:** [Fastify validation and serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/), [PostgreSQL 18 transaction isolation](https://www.postgresql.org/docs/18/transaction-iso.html), [node-postgres transactions](https://node-postgres.com/features/transactions), [BullMQ job IDs and duplicate scope](https://docs.bullmq.io/guide/jobs/job-ids), [OWASP API Security Top 10, 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10/), [Google SRE Workbook on SLOs](https://sre.google/workbook/implementing-slos/) and [Node.js test runner](https://nodejs.org/api/test.html). The six journeys, HTTP status choices, 99% exercise target and twelve-scenario coverage contract are course **design choices**, not defaults of those products.

**Local verification:** Record the real Node.js version, exact commands and outcomes in [project progress](../README.md) when publishing. This chapter's example and tests exercise a **local planning model only**. No full Support Desk deployment, database/queue integration, live SLO measurement, end-to-end security assessment or performance improvement is claimed. Outstanding infrastructure checks remain in [the local queue](../LOCAL-VERIFICATION.md).

**2026-11-28 checker verification:** In a clean Linux x86_64 copy with Node.js 26.13.1, `node --test design.test.mjs` passed 8/8. The checker accepted the reference solution and a temporary candidate that throws `RangeError` and `TypeError` with empty messages. It rejected candidates that threw a generic `Error` with the original messages. The starter exited 1 and invoking the checker without a candidate exited 2. Constructor matching uses [Node.js assert.throws](https://nodejs.org/api/assert.html#assertthrowsfn-error-message).

# Verification record: 61. Retries, idempotency and dead letters

Dated evidence for [the lesson](../../chapters/61-retries-idempotency-and-dead-letters/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary documentation reviewed **2026-11-13**: [BullMQ retry and backoff](https://docs.bullmq.io/guide/retrying-failing-jobs), [stalled jobs](https://docs.bullmq.io/guide/jobs/stalled), [stop retrying with UnrecoverableError](https://docs.bullmq.io/patterns/stop-retrying-jobs), [idempotent jobs](https://docs.bullmq.io/patterns/idempotent-jobs), [job IDs](https://docs.bullmq.io/guide/jobs/job-ids), and [failed/completed retention](https://docs.bullmq.io/guide/queues/auto-removal-of-jobs). The three-attempt exponential policy, `evt-` input format, fake gateway and local teaching model are course decisions. The official [Node test runner](https://nodejs.org/api/test.html) documents the local tests.

Optional integration references rechecked **2026-11-16**: [BullMQ retries](https://docs.bullmq.io/guide/retrying-failing-jobs), [unrecoverable failures](https://docs.bullmq.io/patterns/stop-retrying-jobs), [retention](https://docs.bullmq.io/guide/queues/auto-removal-of-jobs), and [connections](https://docs.bullmq.io/guide/connections).

Dependency sources reviewed **2026-11-28**: [BullMQ connections](https://docs.bullmq.io/guide/connections), [ioredis 6.1.0](https://github.com/redis/ioredis/releases/tag/v6.1.0) and [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/).

On **2026-11-28** on Linux x86_64, a clean temporary copy ran `npm ci` with Node.js 26.13.1 and npm 11.20.0. `npm ls bullmq ioredis --depth=0` showed BullMQ 6.7.5 and ioredis 6.1.0. `node --test notice.test.mjs` passed 8/8. `node check.mjs solution.mjs` passed and `node check.mjs starter.mjs` exited 1 for the wrong idempotency key. Both runs of `npm run demo:live` on Redis 8.2.11 observed the expected job states, attempt counts, two simulated effects and retained-ID deduplication. Redis had zero keys after each run. The sender's in-memory receipts and this Redis fixture were tested within each run. See [the reproduction steps](../LOCAL-VERIFICATION.md#verified-chapters-60-61-and-81--bullmq-on-disposable-redis).

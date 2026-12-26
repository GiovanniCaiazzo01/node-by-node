# Verification record: 60. BullMQ and durable job queues

Dated evidence for [the lesson](../../chapters/60-bullmq-and-durable-job-queues/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary documentation reviewed **2026-11-13**: [BullMQ queues](https://docs.bullmq.io/guide/queues/), [workers](https://docs.bullmq.io/guide/workers), [retrying failures](https://docs.bullmq.io/guide/retrying-failing-jobs), [stalled jobs](https://docs.bullmq.io/guide/jobs/stalled), [connections](https://docs.bullmq.io/guide/connections), [production persistence](https://docs.bullmq.io/guide/going-to-production) and [BullMQ v6.7.5 release](https://github.com/taskforcesh/bullmq/releases/tag/v6.7.5). The selected payload, three attempts, two-second fixed delay, simulation and ephemeral namespace are course decisions.

Dependency sources reviewed **2026-11-28**: [BullMQ connections](https://docs.bullmq.io/guide/connections), [ioredis 6.1.0](https://github.com/redis/ioredis/releases/tag/v6.1.0) and [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/).

On **2026-11-28** on Linux x86_64, a clean temporary copy ran `npm ci` with Node.js 26.13.1 and npm 11.20.0. `npm ls bullmq ioredis --depth=0` showed BullMQ 6.7.5 and ioredis 6.1.0. `node --test queue.test.mjs` passed 6/6. `node check.mjs solution.mjs` passed and `node check.mjs starter.mjs` exited 1 for extra job fields. Two runs of `npm run demo:live` on Redis 8.2.11 each observed a waiting job, completion by a separate process, and removal of the demo queue. Redis had zero keys after each run. The exercise used a simulated sender and Redis without persistence. See [the reproduction steps](../LOCAL-VERIFICATION.md#verified-chapters-60-61-and-81--bullmq-on-disposable-redis).

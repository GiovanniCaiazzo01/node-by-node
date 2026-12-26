# Verification record: 74. Dependency and pool bottlenecks

Dated evidence for [the lesson](../../chapters/74-dependency-and-pool-bottlenecks/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official documentation consulted **2026-11-14**: [node-postgres Pool](https://node-postgres.com/apis/pool) (waiters, size and acquisition timeouts), [Redis latency monitor](https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency-monitor/) (server-side latency events), [BullMQ Worker concurrency](https://docs.bullmq.io/guide/workers/concurrency) (local concurrency), [Node.js performance hooks](https://nodejs.org/api/perf_hooks.html) (`performance.now()`), [Node.js HTTP](https://nodejs.org/api/http.html) and [Node.js test runner](https://nodejs.org/api/test.html). The `2+2` admission budget, six requests, 45-ms delay, response shape and nearest-rank p95 are teaching decisions, not product defaults.

For the live pool example, checked [node-postgres pool properties](https://node-postgres.com/apis/pool#properties), [PostgreSQL 18 `pg_sleep`](https://www.postgresql.org/docs/18/functions-datetime.html#FUNCTIONS-DATETIME-DELAY) and [Node.js `performance.now()`](https://nodejs.org/api/perf_hooks.html#performancenow) on November 28, 2026. See the [recorded local PostgreSQL runs](../LOCAL-VERIFICATION.md#verified-chapter-74--checkout-on-a-real-postgresql-pool) for the measured values and limits.

# Verification record: 82. Containers and runtime resource limits

Dated evidence for [the lesson](../../chapters/82-containers-and-runtime-resource-limits/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official documentation checked **2026-11-14**: [Node.js `os.availableParallelism()` and `os.cpus()`](https://nodejs.org/api/os.html), [Node.js signal events](https://nodejs.org/api/process.html), [Docker resource constraints](https://docs.docker.com/engine/containers/resource_constraints/), and [Linux cgroup v2 CPU and memory controllers](https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v2.html). The exercise's integer rounding, 8-Worker default cap and examples are design decisions; no measured optimal pool size is claimed.

**Verified on November 28, 2026:** Docker 29.10.1 ran the chapter image with Node.js 22.16.0 on Linux x86_64. The two containers reported `cpu.max` values `150000 100000` and `50000 100000`, memory ceilings 256 and 128 MiB, and one chosen worker in both cases. The signal demo logged `ready pid=1`, reported SIGTERM and exited 0 after [Docker stop](https://docs.docker.com/reference/cli/docker/container/stop/). The local capacity tests and reference checker also passed on Node.js 26.13.1. These observations cover the idle fixture. [Reproduction steps](../LOCAL-VERIFICATION.md#verified-chapter-82--docker-cgroup-quotas-and-sigterm).

**November 28 follow-up:** A controlled delay at the readiness line reproduced the original signal race on Node.js 24.22.1. With the handler registered first, all six tests passed under the same delay. [Reproduction record](../LOCAL-VERIFICATION.md#local-regression-sweep-on-nodejs-24) · [Node.js child process `close` event](https://nodejs.org/api/child_process.html#event-close).

# Verification record: 55. Security review and CI gates

Dated evidence for [the lesson](../../chapters/55-security-review-and-ci-gates/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official primary references checked **2026-11-13**: [Node.js test runner](https://nodejs.org/api/test.html), [Node.js child processes](https://nodejs.org/api/child_process.html), [npm ci (npm 10)](https://docs.npmjs.com/cli/v10/commands/npm-ci/), [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/), [GitHub Actions permissions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) and [GitHub credentials and revocation](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure). The six local assertions and choice of audit threshold are teaching policies, not universal certification standards.

**Initial offline verification.** On Linux x86_64 with Node.js `v22.16.0` and npm `10.9.2`, the five JavaScript files passed `node --check`. `node gate.mjs` passed three `node:test` cases and the six-boundary reference check. `node check.mjs unsafe-unscoped.mjs` exited **1** for `cross-owner read must be denied`; the invalid CLI argument case exited **2**. The original Chapter 51 service, Chapter 52 admin service and Chapter 54 fixture were copied for local testing and compared with their Git blob hashes. The local gate did **not** install dependencies, run `npm audit`, check secrets automatically, invoke HTTP or use PostgreSQL.

**November 28, 2026.** The [recorded local release gate](../LOCAL-VERIFICATION.md#verified-chapter-55--local-capstone-release-gate) covers the installed dependency tree and the live Fastify, PostgreSQL and Redis checks. Hosted CI verification is still pending.

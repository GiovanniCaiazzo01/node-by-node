# Project state

All 88 chapters are written, each with a lesson, a lab and an explained solution. The [capstone](../capstone/README.md) runs locally with PostgreSQL, Redis and BullMQ.

## Not yet verified

- **Chapter 64:** a live Cloudinary upload, authenticated delivery and deletion.
- **Chapter 65:** a real Google sign-in through a browser.
- **Hosting:** the capstone has only been deployed locally, in containers.

The [verification checklist](LOCAL-VERIFICATION.md) has the steps for each open check and the record of completed cross-chapter runs. [Chapter records](verification/README.md) hold the evidence for each lesson.

## Automated checks

| Command | What it covers |
| --- | --- |
| `node scripts/check-links.mjs` | Relative links and heading anchors |
| `node scripts/test-offline.mjs` | Chapter tests and lab checkers that need no service |
| `scripts/test-live.sh` | PostgreSQL and Redis labs on throwaway containers |
| `npm run verify:release` in `capstone/` | Security checks, dependency audit and the recovery drill |

[CI](../.github/workflows/ci.yml) runs all four on pull requests.

## For maintainers

Read [CONTRIBUTING.md](../CONTRIBUTING.md), the [editorial guide](EDITORIAL.md) and the [maintenance runbook](AGENT-RUNBOOK.md). Useful work is a demonstrated defect, a clearer explanation or one of the open checks above. The syllabus is complete, so there is no Chapter 89 to write.

The public repository starts from a single commit. The maintainer keeps the earlier history, including the detailed November 2026 project log, in a private archive. Commit IDs in older verification records refer to that archive.

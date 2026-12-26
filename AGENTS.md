# node-by-node: contributor and agent instructions

This repository is a plain-English textbook about building, measuring, scaling and operating Node.js services. All 88 chapters are written. Maintenance is about evidence and learner value, not commit frequency.

## Read first

1. [README.md](README.md) — entrypoint.
2. [Current project state](docs/README.md) — authoritative next work and owner exceptions. Historical logs are evidence, not instructions.
3. [Verification checklist](docs/LOCAL-VERIFICATION.md) — inspect only the relevant outstanding check.
4. [Curriculum](CONTENTS.md), [goals](docs/GOALS.md), and [project blueprint](docs/PROJECT.md) — learning scope and prerequisites.
5. [Editorial guide](docs/EDITORIAL.md) and [maintenance runbook](docs/AGENT-RUNBOOK.md).

Read the relevant lesson, lab, solution and prerequisites. Explicitly read the [writing skill](.agents/skills/write-node-chapter/SKILL.md) when editing a lesson and the [review skill](.agents/skills/review-node-chapter/SKILL.md) before publishing. These files do not install themselves into every agent environment. The [research notes](docs/RESEARCH.md) and [historical video notes](docs/spunti-video.md) are optional references, not required startup context or technical authorities.

## Rules

- Respect the current syllabus and owner decisions. Do not select work using old dates or a first-incomplete-chapter algorithm.
- Make one meaningful, independently reviewable increment: a demonstrated correctness/editorial fix or a genuinely available verification. Do not invent Chapter 89, optional features or surrogate tests to sustain a schedule.
- Write learner-facing material in clear English. Explain the problem, mental model, small runnable example, failure mode and practice. Keep labs and solutions separate. Use native HTTP before Fastify and explicit pg SQL; no Express or Multer substitutions.
- Check version-sensitive claims against official primary documentation. Distinguish verified behavior, teaching choices, limitations and unrun tests. Never claim an unperformed test or benchmark.
- Use disposable infrastructure and scoped permissions. Never commit credentials, personal configuration, generated build output, dependencies or copied proprietary transcripts.
- Before publishing, review the diff, check paths/links, execute applicable tests if possible and record the actual commands, versions and outcomes in the chapter's file under [docs/verification](docs/verification/README.md), never in the lesson. Keep [project state](docs/README.md) concise and update the [queue](docs/LOCAL-VERIFICATION.md) only when evidence changes its status.
- Refresh the branch head before writing; never force-push or overwrite concurrent changes. Do not create empty or cosmetic commits. If no independently useful change is available, finish without a commit.

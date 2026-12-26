# Maintenance runbook

The 88-chapter syllabus is written. Read [AGENTS.md](../AGENTS.md), [current project state](README.md) and the [verification checklist](LOCAL-VERIFICATION.md) before selecting work. Old progress logs and chapter-level “Next” lines are historical, not a work queue.

## One useful increment

1. Select a concrete pending integration check whose prerequisites are available, or a demonstrated learner-facing defect. Respect the completion criteria in [EDITORIAL.md](EDITORIAL.md).
2. Inspect the relevant lesson and implementation. For version-sensitive behavior, consult applicable official sources. Confirm that a reported defect still exists before fixing it.
3. Reproduce the problem or run the actual integration on a disposable environment. Review scope, inputs, resource cleanup, negative cases and secrets. Fix the smallest meaningful cause, not unrelated features.
4. Use the writing and review skills referenced in AGENTS.md. Run the appropriate checks and validate relative links. Record the actual environment, commands, observed outcomes and limits in the chapter's file under [verification](verification/README.md).
5. Update the pending verification section if the evidence changes it; summarize only current progress, remaining work and blockers in [project state](README.md). Do not copy entire logs into multiple documents.
6. Inspect the diff, verify the latest branch head and publish a coherent commit only when warranted. Keep all learner material and previous evidence recoverable.

## When infrastructure is missing

A mock can demonstrate a checker decision, not a real database transaction, provider identity, queue recovery or network deployment. If a listed real check cannot run, leave it pending. Do not manufacture another simulated regression or a new feature merely to make progress. Previously exhausted partial chapters are not automatically selected again.

If no concrete, independently verified work is available, finish with a short explanation and **no file changes or commit**.

## Unattended execution

Use one writer at a time; verify tool permissions, repository state and branch freshness before publishing. Never force-push, run destructive commands against shared services, disclose secrets or overwrite someone else's work. A scheduler is external to this repository and its successful registration does not establish tool availability. The writing phase has ended; there is no requirement to generate commits on a timer.

---
name: write-node-chapter
description: Write or incrementally improve a beginner-readable node-by-node course chapter, runnable example, lab and solution while verifying Node.js claims and respecting the current syllabus.
---

# Writing a node-by-node chapter

Use this skill when drafting, extending or correcting a learner-facing chapter or laboratory.

1. Read `AGENTS.md`, `docs/README.md`, `docs/GOALS.md`, `CONTENTS.md`, `docs/EDITORIAL.md`, and the chapter's prerequisite materials. Select only an authorized, meaningful maintenance increment; all 88 chapters are written.
2. Identify **one learner question** and the minimum prerequisites. Explain what problem the learner will solve before mentioning tools or versions.
3. Draft in clear English. Prefer short, natural paragraphs; one idea per sentence; explain each new term immediately. Use **problem → model → small runnable example → failure case → lab → recap**.
4. Write actual example files, a specific lab assignment, separate solution and check instructions. Do not inflate examples with code that cannot be run.
5. When introducing concurrency or scaling, contrast the naive case with a measured or observable failure. Explain what `await`, threads, processes and queues do not fix.
6. Consult official, relevant API documentation for each version-sensitive claim and link the useful ones under Further reading. Record dates in `docs/verification/`. Never invent execution or benchmark results.
7. Read the review skill and perform its checks. Record evidence in `docs/verification/<chapter>.md` and update `docs/LOCAL-VERIFICATION.md` and the concise `docs/README.md` only as needed. Mark work complete only with the full rubric satisfied.
8. Commit only a meaningful verified increment; do not create changes solely to satisfy a schedule.

Reference: `docs/EDITORIAL.md` is the canonical style guide; this skill is the executable writing workflow.

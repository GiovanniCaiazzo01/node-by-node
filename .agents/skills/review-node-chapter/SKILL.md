---
name: review-node-chapter
description: Review a node-by-node lesson for teaching clarity, factual correctness, source quality, reproducibility, security, failures, and honest benchmark/test evidence before a commit.
---

# Review a node-by-node chapter

Use this skill after drafting a lesson or when quality-checking previously written material.

## Editorial pass

- Is the first paragraph about a concrete learner need, not setup or metadata?
- Does the lesson develop one main idea at a time, with natural, readable English and terms defined at first use?
- Does the example demonstrate the exact mechanism claimed? Are variable names, errors and expected output understandable?
- Can a learner do the lab without seeing the solution first? Does the solution explain the reasoning?
- Can irrelevant setup, repeated disclaimers or long pasted code be moved out of the learning path?

## Technical pass

- Identify each factual or version-sensitive claim. Check the relevant official Node.js/project documentation; record the links and date.
- Distinguish JavaScript on the event loop, native libuv pool work, Worker threads, forked processes and independent instances; do not conflate them.
- For databases/queues/auth, consider failure windows, authorization, idempotency and resource limits.
- For performance claims, demand the actual workload, environment, baseline and comparable observations. Do not treat vendor marketing as independent measurement.

## Reproducibility pass

- Inspect changed files and commands. Run examples, tests and negative cases whenever the environment allows; record exact commands and outcomes.
- If execution, browsing or platform testing is unavailable, say so. Do **not** fabricate PASS, LTS verification or benchmark results.
- Check relative links, code snippets, paths, dependencies, source records and absence of secrets.
- Record exact evidence in `docs/verification/<chapter>.md`, not in the lesson. Update the verification queue and concise project state only when necessary; do not duplicate historical logs. Only declare completion when all chapter acceptance criteria in `docs/EDITORIAL.md` hold.

If major errors remain, request or make a focused correction rather than approving a superficial commit.

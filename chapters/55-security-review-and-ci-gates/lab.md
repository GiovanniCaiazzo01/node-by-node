# Lab — Turn a threat into a failing gate

A colleague suggests removing an owner filter because it appears to make the query simpler. A successful-owner test still passes. Your job is to make a regression visible **before** accepting the change.

Use Node.js 22+ and run the lab in a scratch copy of the course. Keep the chapter directories together so the gate can import the local services and test fixture from Chapters 51, 52 and 54. Use the supplied in-memory accounts and repository.

1. Read the six scenarios in [review.mjs](./review.mjs). Explain why each creates a fresh `makeDesk()` rather than sharing state across checks.
2. Edit [security.test.mjs](./security.test.mjs) in the scratch copy. Keep that filename because `node gate.mjs` runs it by name. Add an independent test in which Bob tries to edit ticket 10, the call returns `not_found`, and `repo.snapshot()` is exactly equal before and after. The equality assertion detects a write that happened before the error was returned.
3. From the Chapter 55 directory in the scratch copy, run `node gate.mjs`. Look for your new test by name in the output. Run `node check.mjs unsafe-unscoped.mjs` and record the **nonzero exit code and the named failed boundary**.
4. List what this gate does not check: sessions, SQL queries, dependencies, leaked secrets and the CI configuration itself. For a project with dependencies, explain when you would run `npm ci` and `npm audit --audit-level=high`.

**Success criteria:** your new test passes for the real owner-scoped implementation, the deliberate unscoped candidate is rejected for cross-owner access, and your notes separate what you ran from what you did not. Compare [solution.md](./solution.md) only after trying the exercise.

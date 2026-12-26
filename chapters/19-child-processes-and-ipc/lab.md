# Lab — safely collect a child process report

A support-desk worker runs a **trusted local Node.js script** to format a ticket report. Implement `runReport(ticketId, { spawnChild = spawn, maxOutputBytes = 1024 } = {})` in a copy of [starter.mjs](./starter.mjs). Follow these rules before reading [solution.md](./solution.md):

1. Accept only ticket IDs with 1–32 ASCII letters, digits, underscores or hyphens. Throw `TypeError` otherwise. Require a function for `spawnChild`. Reject non-safe-integer output budgets outside 1–65536 with `RangeError`. Validate all arguments **before** launching a child.
2. Call `spawnChild(process.execPath, [absoluteModuleRelativePathToReportChild, ticketId], { shell: false, stdio: ['ignore', 'pipe', 'pipe'], timeout: 2000 })`. Use `fileURLToPath(new URL(..., import.meta.url))` for the script path.
3. Collect stdout and stderr as byte chunks. Count their **combined** length. If it exceeds the limit, stop adding data and request `child.kill()`. Keep the output-limit failure even if `kill()` throws, and reject after `close`.
4. Listen for errors on the child **and on both output streams**. A stdout/stderr stream error must not crash the parent: remember the first error, request child termination, and reject after `close`. On `close`, also reject overflow, signal termination, or a nonzero exit code (include stderr text if available). Resolve **only** on exit code 0 and return the fully decoded UTF-8 stdout. Remove all installed stream and child listeners after `close`.
5. Do not resolve on `exit`: streams can still carry data. Handle a `spawnChild` function that throws synchronously. The optional factory exists only as a **trusted testing seam**.

Run the checker:

```sh
test -e lab-answer.mjs || cp starter.mjs lab-answer.mjs
# Edit lab-answer.mjs, then:
CHECK_TARGET=./lab-answer.mjs npm test
```

The tests use real Node.js processes, plus a fake child for the `exit`/`close` ordering case.

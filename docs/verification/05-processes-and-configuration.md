# Verification record: 5. Processes and configuration

Dated evidence for [the lesson](../../chapters/05-processes-and-configuration/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official references checked **2026-11-09**:

1. [Node.js Process API](https://nodejs.org/api/process.html) — `process.env`, `process.exitCode`, `process.exit()` output caveats and signal events (current documentation viewed for Node.js v26.13.0).
2. [Node.js command-line options](https://nodejs.org/api/cli.html#--env-filefile) and [environment variables](https://nodejs.org/api/environment_variables.html) — `--env-file` parsing, current process vs file precedence and string values. The flag's release-specific stability status differs across Node.js lines.
3. [Node.js child processes](https://nodejs.org/api/child_process.html) — `spawn`, `spawnSync`, child exit status and signals used by the checker.

**Local verification (2026-11-09):** Linux x86_64, Node.js v22.16.0, npm 10.9.2. The chapter's lockfile was generated using `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund`. `npm ci --offline --ignore-scripts --no-audit --no-fund`, `SUPPORT_DESK_NAME='Support Desk' npm start` and `npm test` passed (7 tests: config parsing, negative inputs, successful/failed process status, environment-file precedence, lab solution and SIGTERM/SIGINT child-process termination). No external registry request, macOS test, Windows signal test, HTTP server, database, load test or production signal-supervision test was performed.

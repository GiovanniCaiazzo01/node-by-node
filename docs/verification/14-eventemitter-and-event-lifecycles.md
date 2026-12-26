# Verification record: 14. EventEmitter and event lifecycles

Dated evidence for [the lesson](../../chapters/14-eventemitter-and-event-lifecycles/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official Node.js [Events API](https://nodejs.org/api/events.html) reviewed online **2026-11-09** (page displayed v26.13.0). Verified `EventEmitter.on`, `once`, `off`, `emit`, `listenerCount`, error-event behavior, `errorMonitor` and warning behavior. The support-desk event name and helper contract above are tutorial design choices, not Node.js standards. [1]

**Local verification (2026-11-09):** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`. `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund` created the dependency-free lockfile. `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test`, `node check.mjs ./solution.js` and `node --check` on JavaScript source files passed. The checker ran **11/11 reference tests**, including synchronous order, filtering, cleanup, once-only reentrancy, an unhandled error monitored without swallowing it, validation and the example's output. No macOS/Windows, other Node versions, real external event source, concurrency across processes, throughput measurements or production error-routing behavior were tested. The tests are for this small synchronous local example, not a distributed event system.

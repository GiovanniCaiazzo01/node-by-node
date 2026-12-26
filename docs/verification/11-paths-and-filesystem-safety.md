# Verification record: 11. Paths and filesystem safety

Dated evidence for [the lesson](../../chapters/11-paths-and-filesystem-safety/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official documentation reviewed online on **2026-11-09**:

1. [Node.js Path API](https://nodejs.org/api/path.html) — `resolve`, `relative`, `isAbsolute`, `sep`, platform differences; the current page displayed Node.js v26.13.0. [1]
2. [Node.js File system API](https://nodejs.org/api/fs.html) — `readFile` accepting file URLs and `fsPromises.realpath()` resolving filesystem paths. [2]
3. [Node.js URL API](https://nodejs.org/api/url.html) and [ECMAScript modules](https://nodejs.org/api/esm.html#importmetaurl) — `fileURLToPath`, `pathToFileURL` and `import.meta.url`. [3]

**Local verification (2026-11-09):** Linux x86_64; Node.js `v22.16.0`, npm `10.9.2`. The no-dependency lockfile was generated using `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund`. `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test`, `node check.mjs ./solution.js` and `node --check` for the JavaScript files succeeded. **14/14 checker tests passed**, covering good reads, nested files, internal and escaping symlinks, traversal, absolute paths, sibling-prefix confusion, invalid arguments, malformed/missing files, file-URL conversion and working-directory independence. A separate negative-run record is in `docs/README.md` once performed. This is a **small static-tree demonstration**. Not tested: Windows/macOS execution, alternative Node/npm versions, live attacker-controlled concurrent filesystem mutation, HTTP requests, large/untrusted file contents or any performance benchmark.

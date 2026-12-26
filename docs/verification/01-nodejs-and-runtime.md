# Verification record: 1. Node.js and the runtime

Dated evidence for [the lesson](../../chapters/01-nodejs-and-runtime/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Technical references, separate from the learning path:

1. [Node.js — Introduction](https://nodejs.org/en/learn/getting-started/introduction-to-nodejs): runtime, V8, and host capabilities.
2. [V8](https://v8.dev/): engine responsibilities.
3. [Node.js — Differences from the browser](https://nodejs.org/en/learn/getting-started/differences-between-nodejs-and-the-browser): environment differences; read alongside the globals reference.
4. [Node.js process API](https://nodejs.org/api/process.html): `process.release`, `process.version`, and `process.versions`.
5. [Node.js globals](https://nodejs.org/api/globals.html): `console` and `fetch`.
6. [Node.js ECMAScript modules](https://nodejs.org/api/esm.html#enabling): `.mjs` files.
7. [Node.js assertion testing](https://nodejs.org/api/assert.html): checker assertions.
8. [Node.js child processes](https://nodejs.org/api/child_process.html): executing the reports from the checker.

The original technical review was performed on **2026-10-24** against Node.js **v24.22.1** documentation. During the editorial revision on **2026-10-25**, the introduction and versioned process/globals documentation were consulted again. These recorded versions describe the review, not an installation requirement. The video informed topic selection, not API claims.

The executable example, lab solution, and checker use Node.js built-ins only. On **2026-10-25**, `node chapters/01-nodejs-and-runtime/check.mjs` passed on Linux x86_64 with Node.js **v24.22.1**, both in the existing environment and in the isolated nvm installation used to verify chapter 2. The result was `PASS: example and lab report`. The JavaScript files were unchanged by the editorial revision. Linux/macOS are the course targets; macOS execution has not been tested.

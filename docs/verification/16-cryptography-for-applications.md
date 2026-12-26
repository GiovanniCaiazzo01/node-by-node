# Verification record: 16. Cryptography for applications

Dated evidence for [the lesson](../../chapters/16-cryptography-for-applications/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official documentation checked online **2026-11-10**:

1. [Node.js Crypto API](https://nodejs.org/api/crypto.html) — `createHash`, `createHmac`, `randomBytes`, `timingSafeEqual`, `scrypt`, authenticated cipher APIs and IV guidance. Current page displayed **v26.13.0**. [1]
2. [Node.js Buffer API](https://nodejs.org/api/buffer.html) — `Buffer.from`/`toString('base64url')`, canonical output and unpadded URL-safe alphabet. [2]

**Local checks (2026-11-10):** Linux x86_64; Node.js `v22.16.0`, npm `10.9.2`. Generated dependency-free npm lockfile with `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund`. Ran `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test`; **12/12 reference checks passed**. The unfinished starter failed 11 checks, as expected. The test covers expiry boundaries, changed tag/message, wrong key, token limits, signed invalid claims and invalid function inputs. **Not verified:** a production secret store, storage or rotation of keys, nonce collision studies, cross-process verification, password hashing parameters, authenticated encryption tests, a full timing side-channel audit, other Node versions, macOS/Windows, independent checkout of the GitHub commit or performance benchmarks. No live login or real ticket authorization was tested.

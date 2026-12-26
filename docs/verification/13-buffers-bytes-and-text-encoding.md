# Verification record: 13. Buffers, bytes and text encoding

Dated evidence for [the lesson](../../chapters/13-buffers-bytes-and-text-encoding/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official references reviewed online on **2026-11-09**:

1. [Node.js Buffer API](https://nodejs.org/api/buffer.html) — `Buffer.from`, `byteLength`, `alloc`, `allocUnsafe`, `subarray`, hex/UTF-8 decoding, 16-bit big-endian read/write, copy and malformed UTF-8 handling. The current page displayed Node.js v26.13.0. [1]
2. [Node.js String decoder API](https://nodejs.org/api/string_decoder.html) — incomplete multibyte sequences held across writes and `end()` behavior. [2]
3. [Node.js util.TextDecoder API](https://nodejs.org/api/util.html#class-utiltextdecoder) — `fatal` and `ignoreBOM` options and ICU limitation. [3]

**Local verification (2026-11-09):** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`. The zero-dependency npm v3 lockfile was generated using `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund`. Executed `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test`, `node check.mjs ./solution.js`, and `node --check` for the JavaScript files. **15/15 reference tests passed**, and the deliberately incomplete starter failed **14/15**, as intended. The example was also checked from a different working directory. **Not verified:** macOS/Windows or other Node/npm versions, a fresh registry installation, an independent checkout of the published commit, ICU-disabled builds, arbitrary large buffers, HTTP/network streams, benchmarks or real protocol interoperability.

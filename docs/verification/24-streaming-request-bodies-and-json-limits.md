# Verification record: 24. Streaming request bodies and JSON limits

Dated evidence for [the lesson](../../chapters/24-streaming-request-bodies-and-json-limits/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary sources checked **2026-11-10**: [Node.js HTTP](https://nodejs.org/api/http.html) (`IncomingMessage`, `message.complete`, `close`, `error`); [Node.js Streams](https://nodejs.org/api/stream.html) (`Readable` and async-iterator early-return destruction); [Node.js Buffer](https://nodejs.org/api/buffer.html) (byte counting); [MDN TextDecoder](https://developer.mozilla.org/en-US/docs/Web/API/TextDecoder) (fatal UTF-8 decoding); [HTTP Semantics, RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html) (400, 413 and 415). Online Node.js API pages displayed v26.13.0. The route, fields, limits, and error strings are **teaching design decisions**.

For actual commands and results see [project memory](../README.md). Built-in Node.js APIs only; `npm ci` installs no dependencies. Not verified: an independent post-commit checkout, macOS/Windows, other Node releases, proxy behavior, slowloris resilience, compressed request bodies, persistent ticket creation, authentication, authorization, malicious-network hardening or production throughput. HTTP tests use local HTTP/1.1, not TLS.

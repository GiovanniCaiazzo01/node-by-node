# Verification record: 21. HTTP requests and responses

Dated evidence for [the lesson](../../chapters/21-http-requests-and-responses/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary sources consulted **2026-11-10**: [1] [RFC 9110, HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html) (particularly methods §9, content metadata §8, HEAD §9.3.2, statuses §15); [2] [MDN HTTP messages](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Messages); [3] [Node.js HTTP API](https://nodejs.org/api/http.html) (current online documentation displayed v26.13.0) and [Node.js Buffer.byteLength](https://nodejs.org/api/buffer.html#static-method-bufferbytelengthstring-encoding). Fixed routes, the ticket title, no-store policy and output contract are **teaching design choices**, not HTTP defaults.

**Local checks (2026-11-10):** See the exact commands and outcomes in [project memory](../README.md). The runnable script uses built-in Node.js APIs only. A checker tests response-plan behavior; no HTTP socket or incoming request body is exercised.

**Not tested:** actual HTTP/1.1 network interoperability, HTTP/2 or HTTP/3, browser behavior, dynamic URL routing, parsing headers and bodies, authentication, user-provided input, content negotiation, caching interactions, Windows/macOS or other Node versions. These topics require later chapters and integration checks.

# Verification record: 23. URL parsing and routing

Dated evidence for [the lesson](../../chapters/23-url-parsing-and-routing/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official references checked **2026-11-10**: [Node.js URL API](https://nodejs.org/api/url.html) (`new URL`, `pathname`, `searchParams`); [Node.js HTTP API](https://nodejs.org/api/http.html) (`IncomingMessage.url`, `createServer`, `writeHead`, `end`); [MDN URLSearchParams](https://developer.mozilla.org/en-US/docs/Web/API/URLSearchParams) (decoding and duplicate parameters). Current Node.js online docs displayed **v26.13.0**. Route shapes, exact allow-list, errors, and fixed ticket ID are **teaching choices**, not HTTP defaults.

For exact local execution commands and results, see [project memory](../README.md). The example and checks need only built-in Node.js APIs; this chapter includes an npm lockfile for repeatable no-dependency setup. **Not verified:** independent fresh checkout after publication, Windows/macOS/other Node versions, routing behind proxies, Unicode normalization policies for arbitrary IDs, authentication, malicious-network hardening, production load, or HTTP/2/3. Tests are loopback HTTP/1.1 plus pure-function cases, not a production security assessment.

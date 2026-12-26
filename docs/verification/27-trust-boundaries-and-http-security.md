# Verification record: 27. Trust boundaries and HTTP security

Dated evidence for [the lesson](../../chapters/27-trust-boundaries-and-http-security/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary documentation reviewed **2026-11-10**: [Node.js HTTP API](https://nodejs.org/api/http.html) (`createServer`, `maxHeaderSize`, `headersTimeout`, `requestTimeout`, default `clientError` response for `HPE_HEADER_OVERFLOW`); [Node.js security best practices](https://nodejs.org/learn/getting-started/security-best-practices) (slow requests and resource budgets); [MDN CORS guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) and [CORS configuration guidance](https://developer.mozilla.org/en-US/docs/Web/Security/Practical_implementation_guides/CORS); [MDN `X-Content-Type-Options`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options); [MDN `Cache-Control`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control). The current Node HTTP page showed **v26.13.0**. The executed runtime and commands/results are documented in [project memory](../README.md).

The route, origin, ticket, timeouts, allowed method/header and error names are **example policy decisions**. The tests run over loopback HTTP/1.1, not in browsers, over public networks or through a reverse proxy. Not verified: browser interoperability, credentialed CORS, cookies/CSRF protection, authentication, authorization, TLS, proxy behavior, adversarial header smuggling, slow-client resistance under load, other Node versions, macOS/Windows or production suitability. This is not a production security audit.

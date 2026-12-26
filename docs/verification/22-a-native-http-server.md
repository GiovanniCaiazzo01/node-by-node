# Verification record: 22. A native HTTP server

Dated evidence for [the lesson](../../chapters/22-a-native-http-server/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Primary documentation checked **2026-11-10**: [Node.js HTTP API](https://nodejs.org/api/http.html) (especially `http.createServer`, `http.IncomingMessage`, `http.ServerResponse.writeHead`, `response.end`, and `server.close`), [Node.js net.Server listen/address](https://nodejs.org/api/net.html) and [Node.js Events API](https://nodejs.org/api/events.html). Online HTTP docs displayed Node.js v26.13.0; runnable checks use the locally installed Node.js version recorded below. The exact paths, reply data, localhost-only binding and the split between planner and network adapter are teaching **design choices**.

Local execution results and environment are recorded in [project memory](../README.md). No external packages are required. Tests use HTTP over loopback (not HTTPS). **Not covered or verified:** adversarial request-body size limits, URL decoding, malformed wire protocol behavior, slow-client/socket resource exhaustion, HTTP/2, HTTP/3, TLS, authentication, cross-platform operation, production throughput or internet exposure.

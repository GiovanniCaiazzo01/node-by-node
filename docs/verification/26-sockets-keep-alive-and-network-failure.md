# Verification record: 26. Sockets, keep-alive and network failure

Dated evidence for [the lesson](../../chapters/26-sockets-keep-alive-and-network-failure/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Checked **2026-11-10** against the official [Node.js HTTP API](https://nodejs.org/api/http.html), especially `http.Agent` (reuse, limits and `agent.destroy()`), `ClientRequest.reusedSocket`, `request.setTimeout`, `IncomingMessage.complete`, request/response events and server timeout properties. The online documentation displayed **Node.js v26.13.0**, while the executed environment and exact results are recorded in [project memory](../README.md). The local-only destination, expected status, byte/deadline budgets, agent size and error names are teaching choices; they are not universal safe values.

No claim is made about production latency/throughput, HTTPS/TLS, DNS, HTTP/2, proxy traversal, public Internet behavior, rate limits, retries, or security against arbitrary outbound destinations. The loopback fixture is not an Internet-facing service. See [Chapter 22](../../chapters/22-a-native-http-server/README.md) for listening/closing the native server and [Chapter 24](../../chapters/24-streaming-request-bodies-and-json-limits/README.md) for inbound streaming limits.

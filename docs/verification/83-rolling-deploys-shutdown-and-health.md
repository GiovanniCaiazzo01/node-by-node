# Verification record: 83. Rolling deploys, shutdown and health

Dated evidence for [the lesson](../../chapters/83-rolling-deploys-shutdown-and-health/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official sources consulted **2026-11-14**: [Node.js v22.16.0 HTTP server close and connection methods](https://nodejs.org/download/release/v22.16.0/docs/api/http.html), [Node.js process signals](https://nodejs.org/download/release/v22.16.0/docs/api/process.html), [Node.js child processes](https://nodejs.org/download/release/v22.16.0/docs/api/child_process.html), [Kubernetes Pod termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/), [Kubernetes Deployment rolling updates](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) and [Fastify server shutdown lifecycle](https://fastify.dev/docs/latest/Reference/Server/). The example uses native HTTP to make the sequence visible; it does not claim Fastify's exact hook behavior was executed. Its 700-ms withdrawal window, 2,400-ms deadline, JSON shape and in-memory held request are teaching decisions.

For commands actually run and remaining limitations, see [project progress](../README.md). Real Kubernetes, Docker, Fastify/PostgreSQL, external balancers, persistent jobs, WebSockets/HTTP/2 and deployment availability were **not tested** in this local lesson.

**Additional local verification, 2026-11-17:** On Linux x86_64, Node.js v22.16.0, the forced-deadline test exercised real child-process signals and loopback HTTP alongside the existing successful rollout test. The combined suite passed **8/8** normally and with `--unhandled-rejections=strict`. The forced case observed a dropped response and normal process exit after the announced shutdown deadline. Rechecked [Node.js v22 HTTP shutdown documentation](https://nodejs.org/download/release/v22.16.0/docs/api/http.html), specifically `server.close()` and `server.closeAllConnections()`. This adds failure-case evidence, not a production deployment or database transaction test. Chapter 29 remains owner-deferred.

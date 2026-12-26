# Lab — readiness and resource cleanup

Use a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. Export `buildService({ resource })`, returning `{ app, markUnready }`. Create a new Fastify app on every call and keep the readiness state private to that instance. No database is needed; the checker injects a training resource with `beats` and an async `close()` method.

Implement all requirements without opening [solution.md](./solution.md):

1. `GET /live` returns status 200 and JSON `{ "alive": true }` while the app runs.
2. `GET /ready` initially returns status 200 and `{ "ready": true }`. Calling `markUnready()` changes subsequent readiness responses to status 503 and `{ "ready": false }`; liveness remains 200 before the app is closed.
3. `GET /desk/ping` returns `{ "beats": resource.beats }` for the injected resource. Do not share its value between app instances.
4. When `app.close()` runs, call and await `resource.close()` using `onClose`, exactly once for each instance. Do not close it from a request handler or when merely marking unready.
5. Use [shutdown.mjs](./shutdown.mjs) when wiring a signal-driven server; its `createShutdown({ markUnready, close })` guarantees one close attempt even with repeated calls. Do not alter this helper for the lab.

From this chapter directory, with Node.js 22+:

```sh
node --test config.test.mjs shutdown.test.mjs
npm ci
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
```

The unchanged starter is incomplete; it should fail a **readiness assertion** after Fastify has been installed. Once you finish it, `node check.mjs ./answer.mjs` should pass. Compare with `node check.mjs solution.mjs`. `node check.mjs unsafe-always-ready.mjs` must fail for its incorrect readiness behavior, not because of an import error.

Reflect: why should `/live` still be useful while `/ready` reports 503? Why does `onClose` run after in-flight HTTP work, rather than closing the resource as soon as the first termination signal arrives? What might prevent a graceful shutdown from finishing before a deployment timeout?

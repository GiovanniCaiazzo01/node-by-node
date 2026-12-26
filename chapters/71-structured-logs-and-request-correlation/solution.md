# Explained solution — Context belongs to an asynchronous call chain

Read [`solution.mjs`](./solution.mjs) and its shared implementation [`correlation.mjs`](./correlation.mjs). `solution.mjs` re-exports that implementation so the lab and the HTTP demonstration share one implementation.

The key operation is:

```js
return storage.run({ reqId }, () => callback(reqId));
```

`AsyncLocalStorage.run` scopes the store to the callback and asynchronous work created inside it. When that work pauses at `await`, another request can run without replacing its store. When a nested `run` finishes, the parent context is available again. `run` propagates a thrown exception or rejected Promise rather than pretending a failed request succeeded.

For output, the solution **constructs a new object** from known fields instead of spreading `details`. It admits only an application event label, a generated request ID, a numeric ticket ID and an HTTP status. An allow-list like this cannot leak a request body or authorization header that nobody thought about. A list of redaction paths can, because it only removes the secrets you remembered.

The starter uses a shared `currentId` variable. Request B overwrites it while Request A is waiting. When Request A resumes, its final log carries B's ID. `AsyncLocalStorage` fixes this within one process. It does not carry the ID to other processes, Worker threads or queue jobs.

```sh
node check.mjs solution.mjs  # expected PASS, exit 0
node check.mjs starter.mjs   # expected FAIL for interleaved requests, exit 1
node check.mjs               # expected usage error, exit 2
```

This pure Node exercise complements Fastify's built-in `request.log` child logger. In Fastify, prefer that request-aware Pino logger for ordinary route logs; do not add a second AsyncLocalStorage store just to recreate `reqId`. See [`fastify-demo.mjs`](./fastify-demo.mjs) for a working example.

# Explained solution — Group by stable labels

The starter builds its series key from the entire request path. Each new ticket ID adds another entry to the `Map`, so the number of time series depends on customer data instead of a short list of routes.

In [`solution.mjs`](./solution.mjs), `routeLabel()` maps the ticket-detail pattern to `GET /tickets/:id`, the ticket-create endpoint to `POST /tickets`, and everything else to `other`. The match is exact: `/tickets/0`, `/tickets/1?debug=1` and `/tickets/abc` all become `other`. The length check comes first, so an oversized path is never matched or stored.

The status class comes from `Math.floor(statusCode / 100)`. Three routes and five classes allow at most fifteen series.

For each observation, the code increments `count`, adds the duration to `sumMs`, and increments **one** of five buckets. `findIndex()` locates the first upper bound at or above the duration. If there is none, the overflow bucket is used. `snapshot()` copies the bucket arrays so callers cannot change the stored counts.

Invalid durations and status codes are rejected before anything is recorded. A single accepted `NaN` would poison the duration sum permanently.

```sh
node check.mjs solution.mjs   # expected PASS
node check.mjs starter.mjs    # expected failure: raw ticket-ID labels
node --test telemetry.test.mjs
```

## Observation drills

### Long paths

The caller gets a 404, and the request is counted under `other`/`4xx` along with the ordinary missing route. Its span is `ok` because the API handled the request correctly. A long numeric ticket path also becomes `other`. The 2,048-character limit only bounds the work of classifying a path. Request-size limits belong in the HTTP server.

### Forged parents

The API ignores the caller's header and creates its own root span. The lookup accepts the header that the API sends, so its span still links to the API span. Both servers parse the same format, but only one of them has a reason to trust the sender.

### Failed dependency

The statuses are 502, 502 and 404. Two API spans are `error`, one is `ok`, and no lookup spans exist because the lookup handler never ran. Sending a response to the client and completing the lookup are separate outcomes. The handler sends the 502 and rethrows, which lets `runSpan()` record the failure. The outer handler sees `res.writableEnded` and does not write again. The recorder stores no exception text, since error messages can contain private data.

### Separate processes

In [`process-demo.mjs`](./process-demo.mjs), the API calls `tracer.currentTraceparent()` while its span is active and sends the result as a header. In [`lookup-process.mjs`](./lookup-process.mjs), `runSpan('lookup.ticket', …, { incomingTraceparent: request.headers.traceparent })` parses it. The new span keeps the trace ID, takes the API span ID as its parent, and gets its own span ID.

With `--omit-traceparent`, the lookup process has nothing to inherit and starts a new trace. The requests still return 200, so only the trace reveals the problem. With `--lookup-offline`, the lookup process has exited before the requests arrive, and both fail with 502.

### Trace flags

Incoming `ff` becomes `01`, and `04` becomes `00`. `runSpan()` keeps only `Number.parseInt(parent.flags, 16) & 1` because the other bits are reserved in version 00. The sampled bit tells the next service that the caller may have recorded this trace. Our recorder forwards it but never uses it to skip recording.

### Broken recorder

The caller sees the original lookup error. An exception thrown inside `finally` would have replaced it, so `runSpan()` catches errors from `write`. It also attaches a rejection handler to a returned promise. Without that handler, the rejection would be unhandled, and Node.js ends the process by default on an unhandled rejection.

This policy loses telemetry rather than failing ticket work. It cannot help if a recorder throws later from its own timer or callback.

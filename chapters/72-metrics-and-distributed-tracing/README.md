# 72. Metrics and distributed tracing

A Support Desk ticket request is slow. Chapter 71's request ID helps you find its logs, but it does not tell you whether slow requests are common or where the time went. You need two different views: **metrics** summarize many operations, and **traces** follow one operation through its steps.

You will start with a small, dependency-free model and two HTTP servers on your own computer. Building it by hand shows exactly what crosses the network. At the end, an optional drill does the same job with the OpenTelemetry SDK.

## 72.1 Metrics: ask about many requests

A **counter** counts events, such as completed requests. A **histogram** groups observations, such as request durations, into buckets. Ours uses upper bounds of 5, 20, 100 and 500 milliseconds, plus an overflow bucket. Each observation lands in exactly one bucket. Prometheus classic histograms use cumulative buckets instead, so check the format before comparing values.

A **label** (OpenTelemetry says *attribute*) splits a metric into separate time series. We group by route template and HTTP status class:

```text
route=GET /tickets/:id, statusClass=2xx, count=100
```

Suppose you used the raw paths `GET /tickets/123` and `GET /tickets/124` instead. Every ticket would create another series. **Cardinality** is the number of distinct label combinations, and unbounded cardinality makes a metrics system slow and expensive.

Our recorder knows three route labels: `GET /tickets/:id`, `POST /tickets` and `other`. With five status classes, it can never create more than 15 series.

The path comes from the client, so the recorder must also cope with hostile input. It puts any path longer than 2,048 characters in `other` without storing it or matching it against the ticket pattern. The request is still counted. Throwing an error there would be worse: a measurement problem could turn a correctly handled 404 into a failed operation.

## 72.2 Traces: follow one request

A **trace** groups related work under one trace ID. A **span** is one timed operation inside that trace. Each span has its own span ID and may name a parent span.

Across HTTP, the caller must send this context explicitly. The W3C Trace Context standard defines the `traceparent` header for it:

```text
00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
```

The fields are the version, a 16-byte trace ID, the caller's 8-byte span ID, and the trace flags. The receiver keeps the trace ID, creates a new span ID, and records the caller's span as the parent:

```mermaid
sequenceDiagram
  participant C as Caller
  participant A as API
  participant L as Lookup service
  C->>A: GET /tickets/1
  Note over A: trace T, span A1, no parent
  A->>L: traceparent with trace T and parent A1
  Note over L: trace T, span L1, parent A1
  L-->>A: 200
  A-->>C: 200
```

Inside one Node.js process, [`AsyncLocalStorage`](https://nodejs.org/api/async_context.html) keeps the active span available after each `await`. It does not cross a network connection. Only the header does.

[`trace.mjs`](./trace.mjs) implements a small part of the standard. It reads version 00 only, rejects all-zero IDs, and starts a new trace when the header is missing or invalid. It does not handle `tracestate`, `baggage` or sampling decisions.

Version 00 of the [W3C Recommendation](https://www.w3.org/TR/trace-context/#trace-flags) defines one flag, the **sampled** bit. The other bits must be zero when you send the header. An incoming `-ff` therefore leaves as `-01`, and `-04` leaves as `-00`.

## 72.3 Run the two-server experiment

You need Node.js 22 or later and no npm install:

```sh
cd chapters/72-metrics-and-distributed-tracing
node example.mjs
```

```text
HTTP statuses: 200, 200, 404
downstream spans linked to API parents: true
metric series: 2
All IDs and timings are generated for this run, not a benchmark.
```

[`demo-http.mjs`](./demo-http.mjs) starts an API server and a lookup server on random loopback ports. Each successful ticket request produces an API span and a child lookup span. The 404 produces only an API span. Both ticket IDs share one 2xx series, and the 404 creates the second. The lookup is a timer, not a SQL query.

### A public trace header is not a trusted parent

Anyone can send a well-formed `traceparent`. If a public API accepts it, a visitor can choose the trace ID your operators later search for, or attach their requests to an unrelated trace. A valid format says nothing about who sent it.

Our API therefore passes `{ incomingTraceparent: null }` to `runSpan()` and starts a fresh trace for every public request. The internal lookup service does accept the header, because our own API sends it. A service behind a trusted gateway could reasonably continue the gateway's trace instead. Decide this at each boundary, and never use a trace ID for authentication.

### A useful 502 response is not a successful trace

Suppose the lookup service is down. The API catches the error and sends a clean 502. If the traced function then returns normally, its span says `ok`, and someone reading traces will miss the failure.

The API handler avoids this by sending the 502 and then rethrowing inside the span:

```js
} catch (error) {
  res.writeHead(502);
  res.end('Bad Gateway');
  throw error; // The recorder marks the span as failed.
}
```

The outer rejection handler checks `res.writableEnded`, so it does not try to send a second response. A 404 for an unknown route stays `ok`: the API did its job.

Rethrowing suits this tiny recorder. With OpenTelemetry you set the span status directly. Its [HTTP conventions](https://opentelemetry.io/docs/specs/semconv/http/http-spans/) mark 5xx server spans as errors and leave 4xx server spans unset.

## 72.4 A real process boundary: when an HTTP header is missing

The first example runs both servers in one process. This one uses `child_process.fork()` to put the lookup server in its own process, with separate memory and its own `AsyncLocalStorage`:

```sh
node process-demo.mjs
node process-demo.mjs --omit-traceparent
node process-demo.mjs --lookup-offline
```

| Mode | HTTP statuses | What the trace shows |
| --- | --- | --- |
| Default | 200, 200 | Lookup spans linked to API spans |
| `--omit-traceparent` | 200, 200 | Lookup spans start unrelated traces |
| `--lookup-offline` | 502, 502 | Two failed API spans, no lookup spans |

The second mode is easy to miss in production. Every request succeeds, but the trace is broken. HTTP status alone will not reveal it. The third mode is an application failure that the trace reports correctly.

Read [`process-demo.mjs`](./process-demo.mjs) and [`lookup-process.mjs`](./lookup-process.mjs) to find where the header is sent and where it becomes a parent. The child also reports its finished spans over Node's inter-process channel so the script can compare them. That channel plays no part in linking the spans.

## 72.5 OpenTelemetry and the real boundary

In a real application, use **OpenTelemetry** rather than a recorder like ours. It provides standard APIs, SDKs, automatic instrumentation and **exporters**, which send recorded data out of the process. Load automatic instrumentation before the modules it instruments. A **resource** describes the service producing the data, for example through `service.name`.

Telemetry costs CPU, memory and network traffic. Keep attributes bounded, sample when volume requires it, and keep tokens, emails, raw URLs and ticket text out of spans and metrics.

### When the recorder itself fails

Recording must not change the result of the work. An exception thrown from a `finally` block replaces the pending return value or the original error, so an unguarded recorder could turn a successful lookup into a failure.

`runSpan()` catches errors from its `write` callback. If `write` returns a promise, `runSpan()` handles a rejection without waiting for delivery. The cost is that spans can be lost silently. A real service needs a separate way to notice that telemetry has stopped arriving.

### Inspect real OpenTelemetry exports

This drill needs Node.js 22.15 or newer and access to the npm registry, but no Docker or account. The parentheses keep the `cd otel` inside this command:

```sh
(cd otel && npm ci --ignore-scripts && npm test)
```

Both services start the SDK before they obtain a tracer or meter. The API calls `propagation.inject()` before its HTTP request, and the lookup process calls `propagation.extract()` to get the parent. The [service code](./otel/service.mjs) creates its spans explicitly so you can follow the context.

The SDK sends its data as HTTP/JSON in the **OpenTelemetry Protocol** (OTLP) to a local receiver. The [tests](./otel/export.test.mjs) check three outcomes:

1. Two ticket requests produce two linked traces, and both ticket IDs share one route series. Without the internal header, the request still returns 200 but the lookup starts a separate trace.
2. Stopping the lookup service produces a 502, an exported error span and a `5xx` metric observation.
3. Stopping the telemetry receiver causes SDK export errors, while ticket requests keep returning 200.

The receiver only holds payloads in memory for the tests. A production collector, sampling and retention need their own setup and checks.

## 72.6 Practice: stop high-cardinality metrics

Complete the [lab](./lab.md) using [`starter.mjs`](./starter.mjs), which records raw paths as labels. Then read the [explained solution](./solution.md).

```sh
node --test telemetry.test.mjs
node check.mjs solution.mjs   # expected PASS
node check.mjs starter.mjs    # expected failure: raw ticket-ID labels
```

**Recap:** Metrics describe many operations with bounded labels. Traces connect one request's spans, but only if every hop forwards the context. Decide which callers may supply that context, mark failed work as failed, and never let telemetry change a request's outcome.

[Previous chapter](../71-structured-logs-and-request-correlation/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../73-latency-throughput-and-service-objectives/README.md)

## Further reading

- [W3C Trace Context](https://www.w3.org/TR/trace-context/): the `traceparent` format, plus security considerations for incoming headers.
- [OpenTelemetry context propagation](https://opentelemetry.io/docs/concepts/context-propagation/): how context moves between services.
- [OpenTelemetry metrics](https://opentelemetry.io/docs/concepts/signals/metrics/): counters, histograms and attributes.
- [OpenTelemetry for Node.js](https://opentelemetry.io/docs/languages/js/getting-started/nodejs/): automatic instrumentation for a real service.
- [OpenTelemetry JavaScript exporters](https://opentelemetry.io/docs/languages/js/exporters/): sending data to a collector.

[Verification record](../../docs/verification/72-metrics-and-distributed-tracing.md)

# 71. Structured logs and request correlation

Two users open Support Desk tickets at nearly the same time. One request fails. A console message says `lookup failed`, but which request produced it? When logs are just scattered sentences, finding the cause becomes guesswork.

A **structured log** is an event recorded as named fields, commonly one JSON object per line. A **request ID** is an identifier used to connect events from one request. It does not authenticate the caller and it should not contain a user's email, session token or other private value.

## 71.1 Logs answer questions when they have fields

Compare these two messages:

```text
Ticket lookup completed
{"level":"info","event":"ticket.lookup","reqId":"req-1","ticketId":1,"statusCode":200}
```

The JSON line can be searched by event, request ID or status without parsing an English sentence. The ID ties the lookup to other events during the same request. It is **not** a trace ID that automatically follows work into PostgreSQL, a Worker thread or a separate queue consumer. Those boundaries need explicit propagation and separate trust decisions; Chapter 72 will introduce traces.

Log only what answers an operational question. Avoid recording full bodies, headers, cookies, passwords, tokens or raw exception messages by default. A request ID is often safe to show in a response header so a caller can report it to support. Our example generates IDs on the server rather than trusting an arbitrary `x-request-id` supplied by the client.

## 71.2 Why one global variable fails

A common shortcut is `let currentRequestId`. Request A assigns `A` and pauses at `await`. Request B assigns `B`. When A resumes, it logs with `B`, even though no code in A explicitly changed its ID. This is a **concurrency bug**, not a problem with JSON formatting.

```mermaid
sequenceDiagram
  participant A as Request A
  participant V as currentRequestId
  participant B as Request B
  A->>V: set to A
  Note over A: pauses at await
  B->>V: set to B
  Note over A: resumes
  V-->>A: reads B
  Note over A: logs its own event with ID B
```

Node's [`AsyncLocalStorage`](https://nodejs.org/api/async_context.html) associates a small store with an asynchronous execution chain. Our [`correlation.mjs`](./correlation.mjs) uses `run({reqId}, callback)` to start the chain and `getStore()` to read its ID inside later Promise and timer callbacks. A concurrent request receives a different store; nested calls restore their parent context. See [Chapter 7](../07-promises-and-async-await/README.md) for the `await` behavior and [Chapter 68](../68-nodejs-event-loop-metrics/README.md) for scheduling observations.

The store holds only a generated ID. Do not put a whole request object or large payload into it. The context does not cross process boundaries, and some custom callback libraries lose it. For ordinary Fastify route logging, start with Fastify's own `request.log`; you usually do not need your own context store.

## 71.3 Observe two overlapping real HTTP requests

The native HTTP demo reproduces this overlap without installing dependencies. It creates two requests to loopback, gives them different delays, and records `request.start` and `ticket.lookup` for each one. Only allowed numeric fields appear in the log record. One request also carries its own request ID and a dummy bearer token. Neither reaches the log.

```sh
cd chapters/71-structured-logs-and-request-correlation
node --version   # Node.js 22 or later
node example.mjs
```

Expected pattern (the IDs themselves are random and are not printed):

```text
responses: 200, 200
unique server IDs: 2
events per request: 2, 2
caller-supplied ID accepted: false
secret present in logs: false
```

Look at [`http-demo.mjs`](./http-demo.mjs). It starts each HTTP handler under `tracer.run(async (reqId) => { ... })`, then logs on either side of an `await`. The response includes `x-request-id` so a caller can quote the same ID. The server has two fixed tickets and no authentication or database.

## 71.4 Fastify already supplies a Pino request logger

Fastify's built-in logger uses **Pino**, which emits JSON logs. With logging enabled, `request.log` is a **child logger**: it adds the request ID to logs from that request. The standalone [`fastify-demo.mjs`](./fastify-demo.mjs) shows this pattern and uses a server-generated UUID through `genReqId`, with `requestIdHeader: false`. That is Fastify's default, stated explicitly because it matters: accepting an incoming request-ID header lets callers choose the ID. The example uses an allow-listed route and numeric ticket ID and does not log request bodies or full headers. Pino's `redact` option is a second defense, not a reason to log secrets.

The example and the [capstone API](../../capstone/DEPLOY.md#verify-the-deployment) share the same request logging hooks. Each `http.response` record uses a route template, so two requests for different tickets can share the same route label while retaining distinct request IDs. The capstone adds a small error record for handled server failures.

The Fastify variant is optional for this exercise and requires installing its pinned dependency:

```sh
npm ci
node --test fastify.test.mjs
```

The `inject()` test checks three requests, including a deliberately invalid ticket ID, and compares Pino event IDs with the response headers. The captured logs let you check whether overlapping requests kept distinct IDs. The native example uses `JSON.stringify` only to make the fields visible; use Pino in a real service.

## 71.5 Practice and failure cases

Complete [the independent lab](./lab.md) before reading [the explained solution](./solution.md). You will fix a process-global request-ID variable and preserve IDs across overlapping `await` operations. The checker also rejects a solution that logs arbitrary extra fields.

```sh
node --test logs.test.mjs
node check.mjs solution.mjs  # expected PASS
node check.mjs starter.mjs   # expected failure: IDs cross between requests
```

**Recap:** Record stable event names and small, deliberate fields. Generate or validate correlation IDs at a trust boundary. Keep each request's async context separate. Prefer Fastify's request-aware Pino logger when using Fastify. Chapter 72 carries this idea across service boundaries.

[Previous chapter](../70-heap-gc-and-memory-leaks/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../72-metrics-and-distributed-tracing/README.md)

## Further reading

- [Node.js AsyncLocalStorage](https://nodejs.org/api/async_context.html): context rules, including when context can be lost.
- [Fastify logging](https://fastify.dev/docs/latest/Reference/Logging/): Pino options, serializers and redaction.
- [Fastify server options](https://fastify.dev/docs/latest/Reference/Server/): `genReqId`, `requestIdHeader` and `logController`.
- [Pino](https://github.com/pinojs/pino): the logger behind `request.log`.

[Verification record](../../docs/verification/71-structured-logs-and-request-correlation.md)

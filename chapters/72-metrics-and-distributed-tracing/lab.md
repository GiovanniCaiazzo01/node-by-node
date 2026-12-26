# Lab — Keep request metrics useful when ticket IDs grow

A Support Desk dashboard records a separate series for `/tickets/1`, `/tickets/2` and every other ticket. You need a bounded summary, not a chart with one line per customer resource.

Work in a copy of [`starter.mjs`](./starter.mjs). Implement its exported `createRequestMetrics()` without importing [`solution.mjs`](./solution.mjs). Your factory returns two functions:

- `record({ method, path, statusCode, durationMs })` adds one observation. Accept a string method/path, an integer HTTP status from 100 to 599, and a finite nonnegative duration in milliseconds; reject invalid data with a `TypeError`.
- `snapshot()` returns `{ boundariesMs: [5, 20, 100, 500], series: [...] }`. Each series includes `route`, `statusClass`, `count`, `sumMs`, and `buckets`, an array of five **noncumulative** counts. Each duration belongs in the first bucket whose upper bound includes it, or the last bucket if it exceeds 500 ms.

Use only `GET /tickets/:id` for `GET /tickets/` followed by decimal digits starting with 1–9, and `POST /tickets` for that exact method and path. Use `other` for every other request, including paths longer than 2,048 characters. Group by the HTTP status class (`1xx` through `5xx`). Do not retain raw URLs, query strings, ticket IDs, headers or bodies in metric labels. Return snapshots as copies so callers cannot change stored counts. Multiple IDs must collapse into one series.

Create the copy and check it:

```sh
cd chapters/72-metrics-and-distributed-tracing
test -e my-answer.mjs || cp starter.mjs my-answer.mjs
# Edit my-answer.mjs, then:
node check.mjs my-answer.mjs
node check.mjs starter.mjs    # expected to fail
node check.mjs solution.mjs   # reference; use after trying your answer
node --test telemetry.test.mjs
```

**Success.** One hundred GETs with different ticket IDs produce one `GET /tickets/:id` 2xx series. The checker verifies exact route matches, inclusive bucket boundaries, `TypeError` for invalid observations and snapshot independence in both directions. A new observation leaves earlier snapshots intact.

## Observation drills

These drills use supplied code. Predict each result before you run it, then compare your reasoning with the [explained solution](./solution.md#observation-drills).

1. **Long paths.** Run `node --test path-budget.test.mjs`. It sends a 2,201-character path through the two-server example. What status does the caller get? Which series counts the request? Should its span be `ok` or `error`?
2. **Forged parents.** Run `node --test ingress-trust.test.mjs`. A public caller sends a valid `traceparent`. Which trace ID should the API use? Should the lookup span still link to the API span?
3. **Failed dependency.** Run `node --test lookup-error.test.mjs`. With the lookup stopped, what are the three HTTP statuses and API span statuses? Why must the 404 differ from the 502s?
4. **Separate processes.** Run `node process-demo.mjs`, then repeat it with `--omit-traceparent` and `--lookup-offline`. Which mode breaks the trace and which breaks the lookup? Find the line that sends the header and the line that turns it into a parent. `node --test process-demo.test.mjs process-failure.test.mjs` checks all three modes.
5. **Trace flags.** Run `node --test trace-flags.test.mjs`. What flags should leave the service when the incoming header ends in `-ff` or `-04`?
6. **Broken recorder.** Run `node --test recorder-failure.test.mjs`. If a lookup fails and the recorder also throws, which error should the caller see? What would happen if a rejected promise from the recorder were ignored?

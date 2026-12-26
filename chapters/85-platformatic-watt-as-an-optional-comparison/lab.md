# Lab — decide whether two measurements deserve comparison

Your Support Desk team shows you a faster-looking Watt p95 and proposes switching runtimes. The run, however, used a different concurrency level, and some requests failed. Is the conclusion justified?

## Task

Copy `starter.mjs` to `answer.mjs`. Export `assess(baseline, candidate)` and return exactly `{ comparable: boolean, reason: string }`.

Each report contains:

- `workload`: string `method` and `path`, plus `attempts`, `concurrency` and `warmup`;
- `dataset` and `environment` identifiers chosen **before** testing;
- `succeeded`, `failed` and measured `p95Ms`.

Apply the rules in this order:

1. Return reason `invalid` if either record is invalid. Valid records have at least 40 integer attempts, positive integer concurrency, nonnegative integer warmup, nonempty dataset and environment strings, nonnegative integer success and failure counts that add up to attempts, and a finite nonnegative p95.
2. Return reason `errors` if either run reports failed requests.
3. Return reason `workload` if the workloads, datasets or environments differ.
4. Otherwise return `{ comparable: true, reason: 'matched' }`, **even when Watt is slower**.

Do not compare p95 inside this function.

## Check

```sh
cd chapters/85-platformatic-watt-as-an-optional-comparison
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs   # expected exit 0
node check.mjs ./starter.mjs    # expected exit 1
```

The checker tries invalid records on both sides, changes each workload field in turn and verifies the order of the reasons. It imports your file, so run it only on code you trust.

## Extension — Predict the traffic of a paired run

Suppose `paired.mjs` runs **two pairs** with four measured requests and two warm-up requests per trial.

1. In which order do the four trials run?
2. How many `/tickets/101` requests does each server receive? Include the one from the contract check.
3. The second server returns a 503 during its first measured trial. Which trials appear in the report, and does pair 2 start?
4. The second server instead returns a 503 while warming up for pair 2. What appears in the report now, and why does the failed warm-up have no p95?

Write down your answers, then compare them with the [solution](./solution.md) and with the assertions in `paired.test.mjs` and `warmup-evidence.test.mjs`.

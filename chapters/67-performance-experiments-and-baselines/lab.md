# Lab — make a trustworthy baseline report

A developer runs 20 warm-up requests before measuring ticket reads. The reporting function mixes those initial requests into its latency statistics. That can make the next code change look faster or slower for the wrong reason.

**Your task:** copy [starter.mjs](./starter.mjs) to `my-baseline.mjs`. Keep its named export `summarizeBaseline({ warmup, measured, elapsedMs })`, and return the same fields. The inputs are arrays of `{ ok: boolean, ms: number }` and a positive `elapsedMs` for the measured phase. You can choose a direct implementation; there is no need for HTTP inside this function.

Acceptance criteria:

1. Ignore `warmup` in *all measured metrics*. A warm-up value of 900 ms must not change a measured p95 or the measured attempt count.
2. Count every measured attempt, including failed HTTP responses and timeouts. Error rate is `failures / attempts`, not `failures / successes`.
3. Throughput is `attempts * 1000 / elapsedMs` with **elapsedMs as measured-phase wall time**. Do not add overlapping request durations.
4. Return p50 and p95 using the nearest-rank method on successful measured latencies only. Return `null` for both if there are no successes.
5. Require a warm-up array, and reject an empty measured phase, nonpositive or nonfinite elapsed time, and malformed measured samples. Do not quietly replace bad data with zero.

Try this independent scenario before looking at the solution: warm-up contains one 900 ms success; measured contains successes at 10 and 20 ms plus one 30 ms failure; measured wall time is 1000 ms. The correct summary reports 3 attempts, 1 failure, p50=10 ms, p95=20 ms, throughput=3 requests/s and error rate=1/3.

```sh
test -e my-baseline.mjs || cp starter.mjs my-baseline.mjs
node check.mjs ./my-baseline.mjs
node --test baseline.test.mjs
```

**Second task — observation notebook:** Run `node example.mjs` three times. Write down the exact response count, error count, p50, p95, throughput, machine/Node version, concurrency and timeout. Do the observed values agree exactly? Explain why even identical code does not prove a stable performance result on a shared machine. You need not target any predefined throughput.

Only after completing these tasks, compare [solution.mjs](./solution.mjs) with [solution.md](./solution.md). The checker imports candidate code: run only files you trust. Never execute arbitrary benchmark URLs; the supplied generator permits only loopback HTTP destinations.

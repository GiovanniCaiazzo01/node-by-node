# 67. Performance experiments and baselines

The Support Desk API feels fast when you open one ticket. But a teammate says it is slow under load. **How do you find out whether a change really helped?** First, record a baseline: a repeatable description of the workload and its observed results *before* changing the code.

This chapter makes real HTTP requests to a tiny local ticket endpoint. You need only Node.js. Later chapters apply the same method to larger parts of the system.

## 67.1 Define the question before the number

A performance result without a workload is difficult to interpret. For this exercise, the **workload** is one `GET /tickets?status=open` returning one small JSON document.

A **trial** is one measured run with fixed settings. Record the method, path, response size, concurrency, request count, timeout, machine and Node version. Note which other services are involved; here there are none.

**Concurrency** is the maximum number of requests that the load generator has in progress at once. Our generator uses a *closed-loop* model: each of four client loops starts another request only after its previous request has finished. If responses slow down, the generator also sends requests more slowly. Real users do not wait for each other like that, so a closed-loop test can understate the delays they would see during a stall. This effect is called **coordinated omission**. Generators that send at a fixed arrival rate avoid it.

## 67.2 Separate warm-up from observation

An initial run can include startup effects such as lazy initialization, new connections and JIT compilation. We call that first batch the **warm-up**. Run it with the same method, path, concurrency and timeout, but **do not include its timings in the measured distribution**.

The local example sends 20 warm-up requests followed by 100 measured requests with at most four in flight. The run also uses a per-request deadline of 1,000 ms. Timeouts and non-2xx HTTP responses remain counted as failed attempts; the client does not retry.

```sh
cd chapters/67-performance-experiments-and-baselines
node example.mjs
```

The output has the following shape; your numbers will differ:

```text
Workload: GET /tickets?status=open, 4 closed-loop clients
Warm-up: 20 attempts excluded
Measured: 100 attempts, 0 failures
Observed: <your measured requests/s>, p50 <ms> ms, p95 <ms> ms
Values vary; this is not a production baseline.
```

[example.mjs](./example.mjs) starts a temporary `node:http` server on `127.0.0.1` and closes it in `finally`. [load.mjs](./load.mjs) sends the requests with `fetch()`. It measures intervals with `performance.now()`, a monotonic clock that is unaffected by changes to the system time.

The client and server share one Node.js process, so they compete for the same CPU. A serious test runs the load generator separately.

### Decide what counts as a completed request

The load generator makes several choices that affect the result:

- **Read the whole body.** Timing stops after the response body has arrived. Headers alone do not complete a request.
- **Do not follow redirects.** `fetch()` follows them by default, so you could end up measuring a different server. The runner sets `redirect: 'error'` and counts a redirect as a failure.
- **Limit the body size.** The expected ticket is tiny. A response over 64 KiB counts as a failure, which stops a faulty endpoint from filling the client's memory.
- **Check the content when it matters.** An HTTP 200 can still contain the wrong ticket. `runBatch()` accepts an optional `validateResponse(response, text)` function, and the attempt succeeds only if that function returns `true`. Validation adds client-side work, so use the same check for every version you compare.

The request deadline covers validation too. If an asynchronous validator takes too long, the attempt fails and the next request can start. The validator itself is not cancelled, so keep it short and free of side effects.

This chapter checks only the HTTP status. Chapters 75 and 87 reuse the runner with a validator.

## 67.3 Count failures before celebrating latency

Each measured attempt produces `{ ok, ms }`. `ok` means the HTTP response completed with a 2xx status. A network error, timeout or a 503 is a failure. We do not hide failed requests by dropping them from the denominator.

[baseline.mjs](./baseline.mjs) computes:

- **Error rate:** failed attempts divided by all measured attempts.
- **Throughput:** all completed attempts divided by the measured phase's wall-clock seconds. This is *observed completion rate*, not the server's maximum sustainable rate.
- **p50 and p95:** nearest-rank percentiles of *successful* request durations. Sort the successful durations in ascending order and take the values at `ceil(0.50 × n)` and `ceil(0.95 × n)` (1-based ranks). Other tools may estimate percentiles differently, so state your method.

For example, consider three measured attempts: successful 10 ms, failed 30 ms and successful 20 ms. The result is **three attempts, one failure, error rate 1/3, p50 10 ms, p95 20 ms**. If they finished over one second, observed throughput is three attempts per second. The failed 30 ms request is **not** silently counted as a fast success. If all attempts fail, the success-only percentiles are `null`, not zero.

The sum of per-request durations is **not** the wall time when requests overlap. Likewise, a low p95 among a few surviving requests says little if most requests fail. The report must display errors alongside latency.

## 67.4 Compare like with like

To compare a baseline against one change, keep the workload, concurrency, timeout, client machine, server resources and dependencies as similar as possible. Repeat each trial and retain the raw conditions. If run-to-run variation is larger than the apparent gain, do not call it an improvement. Try one change at a time; a faster response with a rising failure rate is not automatically better.

Run `node example.mjs` three times. Record each output, Node version and conditions. The [observed local trials](./observations.md) show just how much variation can occur in this small shared-process experiment. Do **not** compare those measurements against results collected on your own computer.

CPU frequency changes, background programs, garbage collection and kernel scheduling all add noise. Throughput and latency also tell you only that something changed, not why. Chapter 68 starts on diagnosis.

## 67.5 Independent lab: fix the baseline summary

Open [lab.md](./lab.md) and work from [starter.mjs](./starter.mjs). The starter makes a subtle mistake: it includes warm-up requests in the measured distribution and request count. Implement `summarizeBaseline({ warmup, measured, elapsedMs })` so only measured attempts appear in the report, errors stay visible, and elapsed time is the measured *wall time*. Handle an all-failure sample and invalid measurements explicitly.

```sh
node check.mjs ./starter.mjs   # expected FAIL: warm-up leaks into measured counts
node check.mjs ./solution.mjs  # expected PASS
node --test baseline.test.mjs validation-deadline.test.mjs
```

The checker imports the provided candidate path and executes its code. Use it only with a trusted local file. Try the task without opening [solution.mjs](./solution.mjs), then read the [explained solution](./solution.md).

**Recap:** A baseline records the workload, the environment and the outcome of every request. Warm up separately, keep failures in the report, and repeat the run before deciding what to optimize.

[Previous chapter](../66-failure-recovery-integration-lab/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../68-nodejs-event-loop-metrics/README.md)

## Further reading

- [Node.js performance hooks](https://nodejs.org/api/perf_hooks.html): `performance.now()` and other timing tools.
- [Node.js globals](https://nodejs.org/api/globals.html): `fetch()` and `AbortSignal.timeout()`.
- [Fetch Standard: redirect mode](https://fetch.spec.whatwg.org/#concept-request-redirect-mode): what `follow`, `error` and `manual` do.
- [Node.js test runner](https://nodejs.org/api/test.html): the runner used for this chapter's checks.

[Verification record](../../docs/verification/67-performance-experiments-and-baselines.md)

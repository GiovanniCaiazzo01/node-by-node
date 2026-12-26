# 87. Make and measure an improvement

Your ticket view takes longer than expected. Someone suggests adding more API replicas. But the trace from [Chapter 75](../75-performance-debugging-laboratory/README.md) showed a simpler cause: two independent downstream reads were started one after the other. **How do you decide whether the correction is good enough to keep?** Measure the original and the change, then check correctness, failures and resource use alongside speed.

You practice the decision here on a small system: the two HTTP servers from Chapter 75 and the load runner from [Chapter 67](../67-performance-experiments-and-baselines/README.md). It needs no database or npm packages. Afterwards you apply the same method to the complete backend with the [capstone load exercise](../../capstone/LOAD.md).

## 87.1 State a falsifiable hypothesis

The ticket view needs a ticket record and an activity count. Both depend on the same known ticket ID. The original code starts the activity request only **after** the ticket request finishes:

```js
const ticket = await loadTicket(ticketId);
const activity = await loadActivity(ticketId);
```

The candidate begins both independent waits before collecting their results:

```js
const [ticket, activity] = await Promise.all([
  loadTicket(ticketId),
  loadActivity(ticketId),
]);
```

Our hypothesis is narrow: *overlapping those waits will reduce end-to-end ticket-view latency under a controlled local workload*. `Promise.all` does not make the dependency faster. It has a cost, too: each view now holds two downstream requests at once. If one fails, the other is not cancelled automatically.

## 87.2 Decide what must stay the same

Before timing anything, [`measure.mjs`](./measure.mjs) fetches both versions and asserts the same HTTP 200 response body. It also makes the activity dependency return 503 and checks that both API variants respond with the same HTTP **502** error body. A faster endpoint that returns the wrong ticket is not an improvement.

One check before the test is not enough, because some errors appear only **under load**. The runner therefore compares every response with the [expected ticket](../75-performance-debugging-laboratory/contract.mjs). A wrong ticket counts as a failed request even with HTTP 200, and a wrong response during warm-up aborts the experiment.

The script then measures three *paired* rounds. Each round runs the original and the candidate against the same dependency, which waits 25 ms before it answers. It alternates order to reduce a simple first-run advantage:

```text
Round 1: before, after
Round 2: after, before
Round 3: before, after
```

For each variant it warms up eight requests (excluded from results), then sends **24** measured requests with up to **four** closed-loop clients and a **1,000 ms** deadline per request. The client consumes each response body. The summary contains the p95 of the successful requests, the failures and the completed attempts per second. The dependency also counts how many reads overlap at its busiest point.

With 24 samples, p95 is simply the second-slowest request. One hiccup can move it, which is why a single window proves little.

## 87.3 Run the experiment

```sh
cd chapters/87-make-and-measure-an-improvement
node --version
node example.mjs
node --test improvement.test.mjs
```

[`example.mjs`](./example.mjs) prints six measurement windows and a review decision. Your milliseconds will differ. The two runs in [observations.md](./observations.md) show how one noisy window can change the conclusion even when the others improve.

A *paired p95 reduction* is computed here as:

```text
100 × (beforeP95 - afterP95) / beforeP95
```

Compare the errors, completed attempts per second and peak dependency concurrency too. A closed-loop client sends less work when responses slow down, so its completion rate is not the capacity of the service.

## 87.4 A release decision needs more than one number

The lab asks you to implement `reviewImprovement(evidence)`. It calls a result **`promising`** only when all of these hold:

- Both the normal response contract and failed-dependency response were checked.
- At least three pairs use matching method, path, dependency delay, warm-up, request count, concurrency and timeout; each variant has at least 24 measured attempts.
- No measured attempt failed; every pair's candidate p95 is lower, and the median paired reduction is at least **10%**.
- The candidate's observed completed-attempt rate is no worse than **90%** of the baseline in each pair.
- No window exceeds **eight** concurrent downstream reads in this fixture.

For an **even** number of paired trials, sort the reductions and average the two middle values. For example, reductions of 2%, 3%, 15% and 20% have a median of **9%**, not 15%. That evidence fails this exercise's 10% gate. With an odd number of trials, use the single middle value. Check the threshold before rounding the reported percentage.

The thresholds are invented for this exercise. What matters is that you choose them **before** you see the results. `promising` means *worth examining under realistic conditions*. Anything else is **`inconclusive`**, with the reasons listed. A missing p95 is not zero, and malformed evidence must not become a green result.

## 87.5 Lab: reject a misleading improvement report

Read [the task](./lab.md), repair the [starter](./starter.mjs) and only then open the [explained solution](./solution.md). The starter looks at the last pair's p95 and ignores a regression in another pair, failures, mismatched workloads and downstream overload.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs  # expected PASS, exit 0
node check.mjs ./starter.mjs   # expected FAIL, exit 1
node check.mjs                 # expected usage error, exit 2
```

The checker imports your file, so run it only on code you trust. Its records are invented; only `example.mjs` measures anything.

## 87.6 Apply it to the finished backend

Now run the [capstone load exercise](../../capstone/LOAD.md). It has the same shape as this chapter: alternating windows, response checks and one change. The service is the real one, with signed-in users, a PostgreSQL pool and notifications delivered through BullMQ. The change is how long the relay pauses between events.

Before you run it, write down which number you expect to move and which should stay the same. HTTP latency and notification delay are separate paths, so an improvement in one says nothing about the other.

## Recap

Keep the response and failure behavior correct. Change one diagnosed cause, warm up separately, alternate comparable trials and count unsuccessful attempts. Treat extra downstream concurrency as a cost. If one window disagrees with the others, gather better evidence rather than selecting the nicest number. **Next:** Chapter 88 turns this evidence into a runbook and closes the book.

[Previous chapter](../86-design-the-final-support-desk/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../88-production-runbook-and-final-review/README.md)

## Further reading

- [Google SRE Workbook: Canarying Releases](https://sre.google/workbook/canarying-releases/): testing a promising change on a small share of real traffic.
- [NIST: Measures of Location](https://www.itl.nist.gov/div898/handbook/eda/section3/eda351.htm): the median and why it resists outliers.
- [Node.js performance hooks](https://nodejs.org/api/perf_hooks.html): `performance.now()` and event-loop measurements.

[Verification record](../../docs/verification/87-make-and-measure-an-improvement.md)

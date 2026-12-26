# Explained solution — make a decision from comparable evidence

The [reference solution](./solution.mjs) distinguishes **bad input** from **unconvincing evidence**. A malformed report throws: a negative failure count or a missing workload would make the arithmetic meaningless. A valid experiment that becomes slower returns `inconclusive`, not an exception. This difference matters in a review dashboard, where errors in the reporting pipeline should not be mistaken for a measured regression.

First it checks the two correctness flags and the number of paired trials. Then it walks every report, validates numeric values and compares a normalized workload key. The key contains the method, route, synthetic dependency delay, request count, warm-up count, concurrency and timeout. If even one candidate used a different workload, the comparison is not trustworthy.

Next it checks errors and the dependency peak **before** computing the apparent gain. A fast 503 must not count as a success. A client that sends two dependent reads together may raise the number of concurrent downstream requests even though latency improves; in a real service, compare that peak with the size of the database pool.

For each comparable pair, the solution computes `(before.p95Ms - after.p95Ms) / before.p95Ms × 100`. For an odd number of pairs, it takes the middle sorted reduction. For an even number, it averages the two middle reductions, as in [NIST's median definition](https://www.itl.nist.gov/div898/handbook/eda/section3/eda351.htm). It compares the **unrounded median** with the exercise's 10% threshold, while also requiring **every** pair to improve and the observed completed-attempt rate to stay within the exercise's 10% floor. An all-failure sample has `p95Ms: null` and cannot be promoted into a very low latency. When there is no valid p95 reduction in every pair, `medianP95ReductionPct` is `null`. The display value is rounded to one decimal place **after** the decision. For example, gains of 2%, 3%, 15% and 20% have a median of 9%, so that four-pair result is inconclusive even though the upper middle value is 15%.

The [starter](./starter.mjs) looks only at the last pair and claims `promising` even if the contract was never checked. `check.mjs` supplies that case early, then tries failed responses, unequal workloads, high peaks, slower windows and malformed data.

For a live service, a `promising` result is the start of the next experiment. Repeat it with real authorization and queries, watch the pool waits, and release to a small share of traffic first.

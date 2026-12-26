# Lab — would you keep this optimization?

A performance report shows a lower p95 in its final trial. The author wants to release immediately. But an earlier trial got slower, another had errors, and the optimized handler may have exceeded the dependency's safe concurrency. Your task is to review **all** the evidence rather than choosing the nicest number.

Copy `starter.mjs` to `answer.mjs`. Export `reviewImprovement(evidence, { maxPeak = 8 } = {})` and return:

```js
{ decision: 'promising' | 'inconclusive', reasons: string[], medianP95ReductionPct: number | null }
```

`evidence` has boolean `contractChecked`, boolean `failureChecked`, and `pairs` of `{ before, after }` reports. Each report has `settings` (`method`, `path`, `dependencyDelayMs`, `count`, `warmup`, `concurrency`, `timeoutMs`), `attempts`, `failures`, `p95Ms` (nullable if **every attempt failed**), `requestsPerSecond` and `peakDownstream`. Validate the shape and number ranges. Throw `TypeError` for malformed records and `RangeError` for a nonpositive `maxPeak`.

Use the rules in the [lesson](./README.md). Require checked normal and failure behavior, at least three pairs with identical settings across all reports, at least 24 measured attempts per version, and zero errors. Require a positive p95 reduction in **every** pair and a median reduction of at least 10%. The candidate's completed-attempt rate must be at least 90% of the baseline in every pair, and neither version may exceed `maxPeak`. Return `inconclusive` with useful reason strings for valid evidence that falls short.

For the median calculation, sort each pair's percentage reduction. With three pairs use the single middle value; with four pairs average the two middle values. For example, 2%, 3%, 15% and 20% have a median of 9%, below the 10% exercise threshold. Evaluate the threshold before rounding the display value. Your answer should work for both odd and even numbers of pairs.

You can write your own reasons or use IDs such as `contract_unchecked` and `insufficient_pairs`. The checker verifies the decision for each failed requirement and requires at least one non-blank reason for an inconclusive result. Read your reasons to confirm they explain why a decision was inconclusive.

```sh
cd chapters/87-make-and-measure-an-improvement
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs   # should pass
node check.mjs ./starter.mjs    # should fail for unchecked contract
node --test improvement.test.mjs review-gate.test.mjs
```

The checker takes one answer file. Exit `1` means the candidate failed, and exit `2` means the invocation or answer file needs attention.

The checker imports your file, so run it only on code you trust.

Then run `node example.mjs`. Is the result promising or inconclusive on your machine? What else would you want to know before releasing the change to production?

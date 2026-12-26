# Explained solution — require like-for-like observations

Read [`solution.mjs`](./solution.mjs) after trying the lab.

First the solution validates **both** reports. A fast-looking run is not useful if its success count contradicts the attempts, its percentile is not finite or it has too few samples. The 40-request minimum keeps the exercise small; a real comparison needs many more.

Next it checks failures. A run that drops requests can show an attractive percentile because failed requests are left out of the response times.

Finally it compares the request method and path, attempt count, concurrency, warmup, dataset and environment. Only then do the two p95 values describe the same work.

The [`starter`](./starter.mjs) checks only whether the candidate's p95 is lower. It accepts unfair fast samples and rejects fair slower ones. A legitimate experiment must be allowed to show no benefit.

`comparable: true` means that you may look at the numbers, not that the difference is real. Background CPU work, cache state and noise can still explain a small change. Repeat the trials before you decide.

## Extension solution — The traffic of a paired run

1. The order is **native, candidate, candidate, native**. Alternating shows whether being first or second matters.
2. Each server receives one contract request plus two trials of two warm-up and four measured requests: 1 + 2 × (2 + 4) = **13**.
3. The report contains the native trial of pair 1 and the failed candidate trial with its real success and failure counts. Its status is `aborted`, the exit code is 1, and pair 2 does not start.
4. The report contains both trials of pair 1 and `failure: { pair: 2, label: 'candidate', stage: 'warmup' }`. The measurement clock had not started, so there is no latency to report for pair 2.

In both failures the earlier trials are kept because they help you investigate. They still do not support a ranking.

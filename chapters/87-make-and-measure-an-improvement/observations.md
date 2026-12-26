# Two runs of the same experiment

These are two runs of `node example.mjs` on one Linux x86_64 machine with Node.js 22.16.0. The code and workload were identical, yet the review reached different conclusions. Client, API and dependency shared one Node.js process, so scheduling noise affects every number. Your values will differ.

## Run A — an inconclusive first pair

| Pair | Original p95 | Candidate p95 | Original completions/s | Candidate completions/s | Errors (both) | Peak original / candidate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 64.53 ms | 82.58 ms | 67.1 | 94.4 | 0 | 4 / 8 |
| 2 | 65.68 ms | 46.36 ms | 67.4 | 104.4 | 0 | 4 / 8 |
| 3 | 63.13 ms | 43.31 ms | 67.5 | 111.6 | 0 | 4 / 8 |

The review returned **`inconclusive`** because one candidate p95 was worse. This is a useful result, not a failed test: a faster average or completion rate does not erase an unfavorable paired window.

## Run B — promising

| Pair | Original p95 | Candidate p95 | Original completions/s | Candidate completions/s | Errors (both) | Peak original / candidate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 63.65 ms | 36.27 ms | 67.4 | 119.2 | 0 | 4 / 8 |
| 2 | 64.64 ms | 33.51 ms | 66.7 | 125.8 | 0 | 4 / 8 |
| 3 | 59.11 ms | 32.19 ms | 69.1 | 129.0 | 0 | 4 / 8 |

The review returned `promising`, with a **45.6%** median p95 reduction. The candidate also doubled the dependency peak from 4 to 8, which could exhaust a small database pool.

If you had run the experiment only once, chance would have picked your conclusion.

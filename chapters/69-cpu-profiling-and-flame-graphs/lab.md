# Lab — Identify a hot function from sampled frames

A colleague sends you a V8 `.cpuprofile` object. Your job is to report the most frequently sampled **leaf frames**, rather than trusting the order of profile nodes or their optional `hitCount` values.

1. Copy `starter.mjs` to `my-answer.mjs`. Export `topSelfFrames(profile, limit = 5)`.
2. Require an object with `nodes` and `samples` arrays. Each node needs a unique integer `id` and a string `callFrame.functionName`. Reject duplicate or invalid IDs and unknown sampled IDs. Require `limit` to be an integer from 1 through 20.
3. For each ID in `profile.samples`, locate the matching node. Count one self sample for that node's function. Group by **file basename plus function name**; use `(runtime)` for missing URLs and `(anonymous)` for unnamed functions.
4. Return `{ sampleCount, frames }`. Each frame has `{ file, functionName, samples, percent }`; `percent` is its count divided by `sampleCount`, multiplied by 100 and rounded to one decimal. Sort by decreasing samples, then file and function name alphabetically. Return empty frames if there are no samples.
5. Do **not** use `node.hitCount` as a replacement for `profile.samples`. Distinguish sample fractions from elapsed time or total CPU load.

The checker's main input has five samples. `hot` from `slow.mjs` appears three times (60%), while two other function/file pairs appear once each (20%). Another input checks grouping across directories, fallback names, alphabetical ties, decimal rounding and the frame limit. The checker also tries empty and malformed profiles.

```sh
cd chapters/69-cpu-profiling-and-flame-graphs
test -e my-answer.mjs || cp starter.mjs my-answer.mjs
# Edit my-answer.mjs
node check.mjs my-answer.mjs
node --test profile.test.mjs
```

The test suite exercises the repository's reference implementation and a real, bounded `--cpu-prof` subprocess. Use `check.mjs` to test **your own candidate**. It imports and executes your file, so run only trusted code. Read [solution.md](./solution.md) after completing the task. To inspect full call stacks instead of self-sample totals, open a real profile in a profile viewer as described in the [lesson](./README.md).

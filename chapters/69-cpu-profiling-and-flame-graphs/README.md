# 69. CPU profiling and flame graphs

Your ticket-search endpoint is slow, and Chapter 68 shows that the event loop is busy. **Which function is keeping JavaScript occupied?** An event-loop utilization percentage cannot name the culprit. A **CPU profile** samples the call stack while your program runs and helps you find where the CPU is spending its time.

In this lesson, we profile a small, synthetic ticket search. You need only Node.js 22.4 or newer.

## 69.1 A profile is a map of sampled work

A **call stack** records the functions that led to the currently running instruction. A **sample** is a snapshot of that stack. V8 takes one about every millisecond by default; it does not time every function call. A frequently sampled function is a useful *investigation target*, not proof that optimizing it will improve user latency.

Node.js provides `--cpu-prof` to produce a V8 `.cpuprofile` file when the process exits normally. The `--cpu-prof-dir` and `--cpu-prof-name` flags control the output location. These flags are stable in Node.js 22.4.0 and later. A profile may include runtime functions, garbage collection and startup work. Profiling itself has overhead.

The `--cpu-prof` option is different from `--prof`: they produce different formats and require different viewing workflows. We use only `--cpu-prof` here.

## 69.2 Find the repeated work

[`workload.mjs`](./workload.mjs) searches 6,000 invented ticket titles for six words, 20 times. Its `repeated` version normalizes each title again for every word; its `once` version normalizes each title once per scan. Both must return the same match count. The real Support Desk search runs in the database, so treat this purely as a CPU-bound exercise.

```sh
cd chapters/69-cpu-profiling-and-flame-graphs
node example.mjs
```

The example starts two short child processes with the built-in V8 profiler, reads each resulting profile and removes its temporary directory in `finally`. It prints this *shape* (sample counts and elapsed times will vary):

```text
mode=repeated matches=120000 elapsedMs=<observed>
profile repeated: <count> CPU samples
  workload.mjs:normalizeTitle — <count> self samples (<percent>%)
...
mode=once matches=120000 elapsedMs=<observed>
profile once: <count> CPU samples
...
```

The faster version normalizes each title once instead of up to six times, and returns the same matches. `normalizeTitle` can still top both lists, because it is still most of the remaining work. A percentage shows a function's share of one profile, not whether the program got faster. Compare elapsed time over repeated runs for that.

## 69.3 Read the profile, then the flame view

To keep profiles for visual inspection, run this from the chapter directory. Each run stores its pair in a separate folder so you can compare runs later.

```sh
(
  set -e
  mkdir -p profiles
  profile_dir=$(mktemp -d profiles/run.XXXXXX)
  node --cpu-prof --cpu-prof-dir="$profile_dir" --cpu-prof-name=repeated.cpuprofile workload.mjs repeated
  node --cpu-prof --cpu-prof-dir="$profile_dir" --cpu-prof-name=once.cpuprofile workload.mjs once
  printf 'Profiles saved in %s\n' "$profile_dir"
)
```

Open `repeated.cpuprofile` or `once.cpuprofile` from the printed directory in Visual Studio Code's built-in JavaScript profile viewer. Its **bottom-up** table highlights where samples accumulate. The viewer also offers a **flame** view (which may request a companion extension) and a **left-heavy** grouped view. A flame view shows call stacks as nested bars: look at the parent path to understand *why* a hot function ran. A wide bar suggests substantial sampled work in that stack. The chronological view and grouped view answer different questions; neither one is a timeline of incoming HTTP requests.

Our [`solution.mjs`](./solution.mjs) provides a much smaller textual summary. It counts only the **sampled leaf frame** from each `profile.samples` ID. This is a *self-sample count*, not inclusive time (which would include descendants). It groups frames by function name and file basename for readability; two different directories with the same basename could still collide. Its percentages are fractions of the **captured samples**, not percentages of machine CPU or request latency. Use the full graphical viewer when call paths matter.

A CPU profile also cannot explain time spent waiting for PostgreSQL while JavaScript is idle. Pair it with Chapter 67 request latency, Chapter 68 event-loop signals and dependency measurements before deciding whether to optimize JavaScript, a query, or something else.

**Privacy:** CPU profiles may expose local file paths and function names. Use synthetic data here, do not commit generated profiles, and review them before sharing. The chapter's `.gitignore` excludes its generated `profiles/` folder and `.cpuprofile` files.

## 69.4 Practice: do not confuse nodes with samples

Open the [independent lab](./lab.md). The starter reports `node.hitCount` fields as if they were the recorded `profile.samples` IDs. V8 creates a separate node for each call path, so a hot function called from several places has its count split across nodes. The field is also optional, and its totals may not match the samples exactly. Implement `topSelfFrames(profile, limit)` with a sample-ID lookup, a stable sort and explicit empty/error cases. Afterward read the [separate explained solution](./solution.md).

```sh
node --test profile.test.mjs
node check.mjs solution.mjs  # expected exit 0
node check.mjs starter.mjs   # expected failure from wrong sample count, exit 1
```

**Recap:** event-loop delay says the loop was late, and a CPU profile shows which functions were running. Compare *self* and *total* cost, read the calling stack, change one thing, check the result is still correct, then repeat the same workload.

[Previous chapter](../68-nodejs-event-loop-metrics/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../70-heap-gc-and-memory-leaks/README.md)

## Further reading

- [Node.js command-line options](https://nodejs.org/api/cli.html): `--cpu-prof` and its directory, name and interval flags.
- [Node.js Inspector](https://nodejs.org/api/inspector.html): starting and stopping the CPU profiler from code.
- [Visual Studio Code: performance profiling](https://code.visualstudio.com/docs/nodejs/profiling): the table, flame and left-heavy views.
- [Don't Block the Event Loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop): what to do with long synchronous work.

[Verification record](../../docs/verification/69-cpu-profiling-and-flame-graphs.md)

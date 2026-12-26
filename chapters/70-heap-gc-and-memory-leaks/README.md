# 70. Heap, GC and memory leaks

A Support Desk request fails, but the server keeps a diagnostic note for that request forever. Hours later, memory use has climbed. Is the garbage collector failing, or is our code still holding the notes?

In [Chapter 20](../20-memory-garbage-collection-and-lifecycle-basics/README.md), we learned that JavaScript objects can be collected when they are no longer reachable. Here we practice **diagnosing retention**: connecting an application's ownership rule to memory observations and, when appropriate, a heap snapshot. [Chapter 68](../68-nodejs-event-loop-metrics/README.md) measured time spent waiting to run callbacks; [Chapter 69](../69-cpu-profiling-and-flame-graphs/README.md) sampled CPU work. Neither metric tells us which request objects remain referenced.

## 70.1 Five numbers describe different things

`process.memoryUsage()` returns byte counts:

| Field | Meaning |
| --- | --- |
| `heapUsed` | Bytes currently used in the V8 JavaScript heap. |
| `heapTotal` | Bytes allocated for the V8 heap. |
| `rss` | Resident set size: physical memory occupied by the process, including more than V8's heap. |
| `external` | Memory belonging to C++ objects tied to JavaScript objects. |
| `arrayBuffers` | ArrayBuffer, SharedArrayBuffer and Node Buffer allocations, already included within `external`. |

Do **not** add these values together. A Buffer-heavy workload can grow outside `heapUsed`. RSS can also remain high after a collection because runtime and allocator behavior affect the resident footprint. When Node has Worker threads, RSS is process-wide but the other values describe the calling thread.

Use multiple readings under a comparable workload, along with **application counts**: number of requests, active operations, cached objects or listeners. A memory reading by itself cannot establish that the application has leaked objects.

## 70.2 A failure path that keeps a note alive

The intentionally broken [`starter.mjs`](./starter.mjs) adds `{ payload }` to a `Map` before an asynchronous operation. It deletes the entry only after `await work()` succeeds. If that Promise rejects, execution skips the delete. The `Map` is still reachable, so V8 cannot collect the note through that reference.

The corrected [`solution.mjs`](./solution.mjs) uses `try`/`finally`. The request entry exists while its operation is unsettled and is removed on **both** fulfillment and rejection. A new request is refused when the tracked in-flight work reaches its configured limit. This limits tracked ownership; it is not a substitute for a deadline on slow or stuck work.

Run the small workload, which includes deliberately failed requests and synthetic text only:

```sh
cd chapters/70-heap-gc-and-memory-leaks
node example.mjs
```

Each variant runs 90 operations in sequence, and every third one rejects. Expect this pattern:

```text
broken after 90: active=30 heapUsedKiB=<varies> rssMiB=<varies> ...
fixed after 90: active=0 heapUsedKiB=<varies> rssMiB=<varies> ...
```

The `active` count is exact: the broken map retains 30 failed requests and the corrected one retains none. The byte readings are much less useful here. The allocations are small, V8 may collect at any point, and both variants run in the same process. Do not judge either variant by its RSS.

### Watch the leak grow

To see growth clearly, force a collection before each reading. Whatever is left is memory the program still references. [grow.mjs](./grow.mjs) sends batches of 200 failing requests, each with an 8 KB note:

```sh
node --expose-gc grow.mjs
```

One run printed:

```text
leaky after 200 failures: retained=200 growth=1626 KiB
leaky after 400 failures: retained=400 growth=3405 KiB
leaky after 600 failures: retained=600 growth=5017 KiB
leaky after 800 failures: retained=800 growth=6599 KiB
fixed after 200 failures: retained=0 growth=14 KiB
fixed after 400 failures: retained=0 growth=11 KiB
fixed after 600 failures: retained=0 growth=18 KiB
fixed after 800 failures: retained=0 growth=19 KiB
```

The leaky heap grows by about 8 KB per failure and never comes back, even straight after a collection. The fixed heap stays flat. That is the signature to look for: **a rising floor after garbage collection**, not a rising peak. Use `--expose-gc` for experiments like this one, not in a service.

## 70.3 Form a hypothesis, then inspect references

If a service's live request count returns to zero but the diagnostics map keeps growing after each completed batch, our first hypothesis is **a missing cleanup on a failure path**. Check the map count and the rejected-request branch. Fix the ownership bug and repeat the workload before adjusting V8 flags.

A **heap snapshot** captures a graph of reachable objects and their references at one moment. It can help answer *what keeps this object reachable?* A snapshot is **not** the same as a CPU profile or a live memory-use chart. Two snapshots from comparable stages can help narrow down growing retained objects; the graph still needs interpretation.

Node's `v8.writeHeapSnapshot()` writes a V8 heap snapshot. It runs synchronously, blocks that isolate's event loop, and can need roughly twice the current heap size as additional memory. It may cause an out-of-memory crash. A snapshot covers only the calling V8 isolate, not other Worker isolates. **Do not trigger it in a memory-starved production process.** Snapshots may contain private strings and other sensitive values.

Try the disposable synthetic process separately:

```sh
node snapshot.mjs          # writes and removes a local snapshot automatically
node snapshot.mjs --keep   # optional: retains snapshots/synthetic.heapsnapshot
```

The script retains 12 failed synthetic requests in the broken tracker. It writes a real snapshot and prints its file size; without `--keep` it removes the temporary file. If retained, open the `.heapsnapshot` in a compatible heap-snapshot viewer and inspect retaining paths to the diagnostic `Map`. The generated `snapshots/` directory is git-ignored. Never commit or share snapshots containing real application data.

### Read a retaining path

A snapshot's most useful answer is a **retaining path**: the chain of references from a garbage-collection root to an object that should be gone. [retaining-path.mjs](./retaining-path.mjs) takes a snapshot, walks its reference graph and prints the shortest path to a leaked entry:

```sh
node retaining-path.mjs
```

```text
2 -> system / NativeContext
global_object -> global (global*)
diagnostics -> Object
run -> run
context -> system / Context
active -> Map
table -> 
6 -> Object
```

Each line is a reference, then the object it leads to. Numbers and internal names can differ between Node.js versions. Read it from the top: the global variable `diagnostics` holds the tracker, its `run` function closes over a scope, that scope holds the `active` Map, and the Map's internal table holds our entry. Now look for the link that should have been cut. The service needs the tracker and its Map, so the mistake is the last step: nobody deleted the entry.

In Chrome DevTools, open the Memory tab, load a `.heapsnapshot` file, select an object and read the **Retainers** panel. It shows the same chain, starting from the object instead of the root.

`node --trace-gc example.mjs` is another optional diagnostic: it prints V8 garbage-collection events. The number and timing of collections vary, so a trace alone cannot prove or disprove a leak.

## 70.4 Practice: release failed request data

Complete the [independent lab](./lab.md) before opening the [explained solution](./solution.md). The task is to make an in-flight diagnostic tracker release its entry on every settled outcome while enforcing a small retention budget. Checks test **references and limits**, not nondeterministic GC timing.

```sh
node --test memory.test.mjs
node check.mjs solution.mjs  # expected exit 0
node check.mjs starter.mjs   # expected failure: rejected entry is retained
```

**Recap:** Start with the program's ownership model. Compare memory metrics and retained-object counts under the same work, then use heap snapshots carefully when a leak hypothesis survives. GC cannot reclaim an object that the application still references. Releasing a reference does not promise an immediate RSS decrease.

[Previous chapter](../69-cpu-profiling-and-flame-graphs/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../71-structured-logs-and-request-correlation/README.md)

## Further reading

- [`process.memoryUsage()`](https://nodejs.org/api/process.html#processmemoryusage): what each field counts.
- [`v8.writeHeapSnapshot()`](https://nodejs.org/api/v8.html#v8writeheapsnapshotfilenameoptions): snapshot costs and warnings.
- [Using heap snapshots](https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot): a guided way to find retained objects.
- [Tracing garbage collection](https://nodejs.org/en/learn/diagnostics/memory/using-gc-traces): reading `--trace-gc` output.

[Verification record](../../docs/verification/70-heap-gc-and-memory-leaks.md)

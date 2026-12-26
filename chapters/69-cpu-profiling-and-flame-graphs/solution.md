# Explained solution — Follow the sample IDs

The implementation in [`solution.mjs`](./solution.mjs) first builds a `Map` from each node's numeric `id` to its `callFrame`. It rejects duplicate node IDs: a later node must not silently overwrite another function's identity.

Next, it walks **`profile.samples`**, not `profile.nodes`. Every sample references a node ID. It resolves that ID, creates a key using the file basename and function name, and increments a counter. A node with a large `hitCount` but no sample IDs in this input contributes nothing to this particular exercise's total. Two functions named `hot` in different files stay distinct.

The denominator is `profile.samples.length`. For example, three of five samples produce `60.0%`. The code sorts the groups by descending count and then by their names to keep ties reproducible; it slices only after sorting. With zero samples, it returns `{ sampleCount: 0, frames: [] }`, which avoids division by zero.

This small table counts **leaf samples**, similar to self cost. A full CPU profile viewer additionally reconstructs stacks using node relationships, which is necessary to understand inclusive cost and the path from a request to its hot function. Filename basenames can collide, and sampling introduces uncertainty.

```sh
node check.mjs solution.mjs   # expected PASS
node check.mjs starter.mjs    # expected FAIL: incorrect sample-ID counts
node check.mjs                # expected usage error, exit 2
```

The reference solution performs no file I/O and requires no external dependencies, so the checker can inject deliberately contradictory `hitCount` metadata. The separate `profile.test.mjs` actually runs Node.js with `--cpu-prof` and verifies that a `.cpuprofile` file with samples was produced, then deletes the fixture directory. The test does not assert that a particular function is always hottest: V8 optimization and host load can change that observation.

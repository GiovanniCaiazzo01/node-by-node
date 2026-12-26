# Lab — Stop a fleet at the shared limit

Two independent Support Desk notification consumers each have two local asynchronous job slots. They both call the same email gateway, which this **exercise** allows at most three simultaneous calls. A consumer's free slot does not mean the gateway has free capacity.

Implement `chooseConsumer(snapshot)` in a copy of [starter.mjs](./starter.mjs). The snapshot has an array `active` (one count per consumer), a positive integer `localLimit` and a positive integer `globalLimit`. Return the **index** of the least-busy eligible consumer, breaking ties with the lowest index. Return `null` if all local slots are full **or** the global limit has been reached. Validate the snapshot and throw `RangeError` for invalid counts or limits. Up to 16 consumers may be present. When the global limit is lowered below the already-active count, refuse new work rather than pretending the active jobs disappeared.

Consider these examples before coding:

| Active per consumer | Local cap | Shared cap | Decision |
| --- | ---: | ---: | --- |
| `[0, 0]` | 2 | 3 | `0` |
| `[2, 0]` | 2 | 3 | `1` |
| `[2, 1]` | 2 | 3 | `null` |
| `[1, 1]` | 2 | 3 | `0` |
| `[2, 1]` | 2 | 2 | `null` |

From this directory:

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs
node check.mjs ./starter.mjs
```

The checker covers ten dispatch cases and ten invalid snapshots. The `active` array must have a count at every index, including for idle consumers. The starter exits 1 for admitting a fourth operation while three are already active. Run the checker with a file you trust and look for exit 0 for a correct answer.

Afterwards, run `node example.mjs`. Explain why a larger queue-consumer fleet can increase Redis activity, database connections and gateway pressure without improving completed notifications. The snapshots here come from one in-process coordinator. Why could several hosts, each making this decision from its own snapshot, still exceed the limit?

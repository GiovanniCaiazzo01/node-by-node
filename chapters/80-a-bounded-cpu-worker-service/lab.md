# Lab — Admit work without hiding an idle Worker

A Support Desk reporting server has `size` Worker slots. `active` slots are already running a task. The waiting queue holds `queued` tasks and has a maximum of `maxQueued` entries. You are writing **one decision function**, not another Worker pool.

Edit a copy of [starter.mjs](./starter.mjs) so that its exported function `chooseAdmission({ active, queued, size, maxQueued })` returns one of three strings:

- `start` if at least one Worker slot is idle, regardless of the remaining queue capacity.
- `queue` if all Workers are busy but the waiting queue still has room.
- `reject` if both capacities are full.

Reject invalid states with `RangeError`. All four inputs must be safe integers; `size` must be 1–4, `maxQueued` 0–16, `active` between 0 and `size`, and `queued` between 0 and `maxQueued`. These bounds are exercise choices.

Try these without reading the reference implementation:

| Active / size | Queued / capacity | Expected |
| --- | --- | --- |
| 0 / 2 | 0 / 2 | `start` |
| 2 / 2 | 0 / 2 | `queue` |
| 2 / 2 | 2 / 2 | `reject` |
| 1 / 1 | 0 / 0 | `reject` |

Run the independent checker:

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
```

The checker runs eight admission cases and twelve invalid states. It checks that an idle Worker can start a task even when the queue has no spare capacity. Run it with a local file you trust. After solving, compare with [solution.md](./solution.md) and [solution.mjs](./solution.mjs).

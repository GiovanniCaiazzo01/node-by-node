# Lab — one recovery probe, not a stampede

A ticket dependency just failed twice. Your circuit is now `open`. After cooldown, you want **one** test request, not dozens. The [starter](./starter.mjs) incorrectly admits requests while the first recovery probe is already in flight.

Implement and export `decideAttempt(snapshot)` in your own `answer.mjs`. It must return exactly `{ allow: boolean, probe: boolean }` and must not mutate its input.

The snapshot contains `phase` (`closed`, `open` or `half-open`), numerical `now` and `openedAt` readings from the same monotonic clock, positive `cooldownMs`, and boolean `probeActive`. These are **caller-controlled observations of an in-process circuit**, not HTTP input.

Acceptance rules:

1. In `closed`, allow an ordinary call (`probe: false`).
2. In `open` before `openedAt + cooldownMs`, refuse.
3. At or after the boundary, allow **one** probe only when no probe is already active.
4. In `half-open`, refuse any other call while the first probe's outcome is pending, even if a snapshot mistakenly says `probeActive: false`.
5. Throw on unknown phase, non-finite clock values, non-finite or nonpositive cooldown, or a non-boolean `probeActive`.

Run:

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs
node check.mjs ./starter.mjs
```

A correct candidate exits `0`. The checker freezes valid snapshots so writing to them fails the exercise. The starter exits `1` because it admits additional probes. Missing arguments exit `2`. The checker imports a regular file from this chapter. Run it with a file you trust. Finish by explaining why a timeout or a successful probe cannot guarantee every later request will succeed.

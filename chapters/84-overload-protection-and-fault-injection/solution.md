# Explained solution — reserve the recovery probe

After attempting [the lab](./lab.md), compare your answer with `decideAttempt` in [circuit.mjs](./circuit.mjs). The checker and HTTP example both use this policy for the reference decision.

The key rule is that **cooldown expiry permits testing, not unlimited traffic**. There are two separate questions: has enough time passed, and has another request already reserved the test slot?

In the closed state, no recovery reservation is required, so return `{ allow: true, probe: false }`. An open circuit with an unexpired cooldown returns `{ allow: false, probe: false }`. Once the cooldown expires, return `{ allow: true, probe: true }` **only if** `probeActive` is false.

The `half-open` state is a useful guard: it means the caller already let a probe through and is waiting for the result. Deny the next request regardless of the other flag. The owner of the circuit must set the phase to half-open **synchronously before yielding**. In Node.js, that prevents another handler from observing a still-open circuit and also reserving the test slot. The [actual circuit](./circuit.mjs) performs this transition in `begin()`.

Validate the input first. A typo such as `halfopen` must not accidentally be treated as normal service. `NaN` timestamps must not be mistaken for an elapsed cooldown. Using a monotonic clock avoids adjustments to wall time from changing the interval unexpectedly.

Run the checker against both candidates:

```sh
node check.mjs ./solution.mjs   # expected PASS
node check.mjs ./starter.mjs    # expected FAIL: already-reserved probe
```

A full implementation must also **finish the probe**: success closes the circuit and resets its failure count; failure reopens it and records a fresh cooldown. Releasing an admission slot and completing the circuit decision are separate cleanup responsibilities. This lesson's process-local example does both. A successful probe is a signal to try normal work, not a guarantee of future health.

The same distinction matters after the circuit recovers. The admission policy decides whether a *new* request may start; the full [circuit implementation](./circuit.mjs) must also handle requests that began before the last trip. It tags each permit with an internal generation, ignores old completions for the recovered circuit's counters, and records each permit's result at most once. The [out-of-order tests](./circuit-generation.test.mjs) show why this is separate from reserving only one probe. An ignored late completion may still have changed the remote system: the guard changes only local failure accounting, not external side effects.

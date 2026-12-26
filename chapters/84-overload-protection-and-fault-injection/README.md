# 84. Overload protection and fault injection

Your Support Desk API sends a request to a ticket dependency. After several failures, the dependency begins recovering. **Should every waiting client immediately try it again?** A flood of recovery requests could make the problem worse.

This chapter combines a small **circuit breaker** and a **concurrent-work gate**, then connects both to two real Node.js HTTP servers on loopback. You can watch errors, timeouts and recovery happen without Docker or npm packages.

## 84.1 Admission is a decision, not a queue

The [admission gate](./gate.mjs) has a fixed number of slots. Calling `enter()` either reserves a slot and returns a release function or returns `null` when all slots are busy. A `finally` block should release the slot on both success and failure.

```js
const release = gate.enter();
if (!release) {
  // Reject this expensive operation rather than queueing without a bound.
  return;
}
try {
  // Perform admitted work.
} finally {
  release();
}
```

This bounds simultaneous operations **within one process**. Three replicas with ten slots each can still send thirty requests to the same database. Review [Chapter 74](../74-dependency-and-pool-bottlenecks/README.md) for the difference between queue time and dependency time.

## 84.2 A circuit protects a struggling dependency

A **circuit breaker** is a client-side rule for refusing dependency calls after a run of failures. In our [circuit module](./circuit.mjs), two consecutive failed attempts open the circuit. While it is **open**, requests are refused before contacting the dependency. After a cooldown, it allows **one test request**, called a *probe*.

```mermaid
flowchart LR
    closed -->|"two failures in a row"| open
    open -->|"cooldown over: one probe"| half["half-open"]
    half -->|"probe succeeds"| closed
    half -->|"probe fails: new cooldown"| open
```

The **half-open** state means one probe is already running. It must not admit another request just because the cooldown has elapsed. The module's `begin()` changes the state synchronously when it reserves that probe, and `finish()` records the result. A success in the closed state resets consecutive failure counting. The clock is injectable so boundary behavior can be tested without sleeping.

**Requests can finish out of order.** Imagine two calls begin while the circuit is closed. The first failure opens the circuit, then a recovery probe succeeds and closes it again. If the second, older call fails only now, should it undo the successful recovery? Here the answer is **no**: it belongs to the earlier outage.

The circuit therefore gives each admitted call a *permit* and remembers which *generation* it belongs to. Every time the circuit opens, a new generation starts. A call from an older generation still returns its HTTP result, but it no longer changes the failure count. Each permit counts only once. The [out-of-order tests](./circuit-generation.test.mjs) show these cases.

Two failures and a 200 ms cooldown keep the example quick to run. Production circuits usually look at a failure *rate* over a time window, because two unlucky failures in a busy service mean little. Each replica also has its own circuit and discovers an outage separately.

## 84.3 What happens across a real HTTP boundary

Open [service.mjs](./service.mjs) and [dependency.mjs](./dependency.mjs). The gateway accepts `GET /tickets/101` and exposes a small `GET /health` endpoint. It reserves an admission slot first, reserves a circuit attempt second, then makes one `fetch` call to the separate ticket server. A `finally` block records the circuit outcome and releases the gate even when the network call fails. There is **no automatic retry**.

| Gateway observation | HTTP status | Meaning in this exercise |
| --- | --- | --- |
| Ticket returned | `200` | Upstream returned the expected ticket |
| Gate full | `503` | Another request has used all admission slots |
| Circuit open or already probing | `503` | No downstream request is made |
| Upstream error or connection failure | `502` | Attempt failed before a valid ticket arrived |
| Upstream replied with the wrong ticket | `502` | Response failed our small validation rule |
| Gateway deadline elapsed | `504` | Gateway stopped waiting for the result |

Both refusals carry `Retry-After: 1`. The hint is not permission to repeat a write. `/health` still responds during ticket overload.

The [dependency fixture](./dependency.mjs) can return a ticket, fail with HTTP 503, return an invalid ticket, or deliberately hold work until the example releases it. The hold lets a test prove that the gateway stopped waiting while the upstream task **continued**.

## 84.4 Cancellation does not roll back remote work

The [gateway](./service.mjs) uses an `AbortController` to end its `fetch` wait after a deadline. If its own HTTP client disconnects, it also aborts the downstream call. It clears the deadline timer and releases the gate in `finally`.

A caller leaving before the dependency responds is **not evidence of a dependency failure**. The gateway records that cancelled attempt as an unknown outcome instead of opening a healthy circuit. An unobserved half-open probe returns the circuit to open with a fresh cooldown; it cannot prove the dependency recovered. A gateway deadline, in contrast, still counts as an unsuccessful attempt in this exercise.

A timeout does **not** prove the upstream operation never happened: the dependency may already have done work. Retrying non-idempotent writes can duplicate effects. [Chapter 61](../61-retries-idempotency-and-dead-letters/README.md) explains idempotency.

Run the experiment with Node.js 22 or later:

```sh
cd chapters/84-overload-protection-and-fault-injection
node example.mjs
node --test policy.test.mjs http.test.mjs circuit-generation.test.mjs client-disconnect.test.mjs
```

The example walks through this sequence and checks each step:

1. A healthy request returns `200`.
2. Two upstream errors become `502` and open the circuit.
3. The next request gets `503` without reaching the dependency.
4. After the cooldown, one held probe runs while a second request is refused.
5. With both slots busy, another request gets `503 overloaded`.
6. A held request reaches the deadline and returns `504`. Its slot is free again, and the upstream work finishes later anyway.

The example advances the circuit's clock by hand, so it does not have to sleep through the cooldown. The [HTTP tests](./http.test.mjs) and [caller-cancellation tests](./client-disconnect.test.mjs) add the less common paths, such as a wrong ticket, a refused connection and a client that leaves early.

## 84.5 Practice: prevent a recovery stampede

The [lab](./lab.md) asks you to repair a pure function that decides whether a request may enter. The [starter](./starter.mjs) admits another recovery probe even while one is already active. Run these commands from this chapter's directory. See the [separate explanation](./solution.md) after attempting it.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs     # expected FAIL until you fix answer.mjs
node check.mjs ./solution.mjs   # expected PASS
node check.mjs ./starter.mjs    # expected FAIL
node --test policy.test.mjs
```

The checker imports and executes your file, so run it only on code you trust.

**Recap:** refuse work when the process-local capacity is full, stop calling a repeatedly failing dependency, hold one recovery probe after cooldown, and distinguish an upstream error from overload and a timed-out wait. A caller that leaves early tells you nothing about the dependency.

[Previous chapter](../83-rolling-deploys-shutdown-and-health/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../85-platformatic-watt-as-an-optional-comparison/README.md)

## Further reading

- [Azure Circuit Breaker pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker): the closed, open and half-open states.
- [Google SRE: Handling Overload](https://sre.google/sre-book/handling-overload/): refusing work early and cheaply.
- [AWS Builders' Library: Timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/): how retries amplify an outage.
- [Node.js AbortController](https://nodejs.org/api/globals.html#class-abortcontroller): cancelling `fetch` and other work.

[Verification record](../../docs/verification/84-overload-protection-and-fault-injection.md)

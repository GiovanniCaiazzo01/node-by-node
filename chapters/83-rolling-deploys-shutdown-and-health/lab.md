# Lab — an unready replica must stop taking new work

A deployment asks an old Support Desk replica to drain. Its `GET /ready` endpoint returns 503, but a request arriving on an already-established connection still begins a new ticket operation. This is a real risk during the interval before a load balancer finishes removing the replica.

Your task is to repair the request-admission decision. Start from [starter.mjs](./starter.mjs). Do not change the HTTP example or the checker.

1. Copy the starter to `answer.mjs` and implement `routeDecision({ phase, route })`.
2. Accept only the phases `serving` and `draining`, and routes `live`, `ready`, `ticket`. Reject other inputs with `RangeError`.
3. In both phases, liveness should return `{ status: 200, admit: false }` because the process still answers checks.
4. Readiness is 200 only when serving; it becomes 503 while draining. A health check does not initiate ticket work.
5. New ticket work is admitted (status 200, `admit: true`) only while serving. While draining it returns 503 and `admit: false`.

Run from this chapter directory:

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs  # expected exit 0
node check.mjs ./starter.mjs   # expected exit 1, draining/ticket
node check.mjs                 # expected exit 2, usage
node --test rollout.test.mjs
```

**Pass criteria:** six decisions and six invalid inputs match the contract. The checker imports and executes your candidate: run only trusted local code. Explain why readiness going to 503 does not instantly prevent traffic on a previously open connection, and why a health endpoint cannot prove that all in-flight ticket writes will succeed.

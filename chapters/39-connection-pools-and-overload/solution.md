# Solution — Limit admission before acquiring a database client

Read the [lab](./lab.md) and attempt the exercise in your copy of [starter.mjs](./starter.mjs) before opening [solution.mjs](./solution.mjs).

The reference creates one admission gate with three active slots and one waiting place. Each `read()` call passes a function to `admission.run()`. The function does **not** acquire a client until the gate grants a slot. This is important: an admission check made *after* `pool.connect()` would still let a large number of callers build up in the pool's own waiting queue.

Inside that slot, the reference obtains a client and runs a parameterized query. The `$1::integer` parameter keeps the ID separate from SQL text. `pg_sleep(0.12)` makes a short delay so an exercise with only six tasks can expose the waiting behavior.

The `try/finally` covers the query after successful checkout. A successful read returns the client to the pool. A failed read passes `true` to `client.release()` so the pool discards that connection, including when the query deadline expires before a reply arrives. If checkout fails, there is no acquired client to release. The admission gate's own `finally` then gives the next queued task its slot or reduces the active count.

With six nearly simultaneous calls, the first three are active, the fourth waits **outside the pool**, and the fifth and sixth receive `OverloadedError`. As work finishes, the fourth receives a slot. The pool itself still has only two clients; one of the three active tasks may briefly wait for checkout inside `pg`. The checker checks both admission and returned IDs instead of asserting a particular elapsed time.

The deliberately [unsafe candidate](./unsafe-unbounded.mjs) sends all six queries directly to `pool.query()`. That method is correct for an individual SQL statement and releases its client automatically, but it does not implement *application admission*. A `max: 2` pool still queues the other callers. The checker therefore rejects it.

In a real service, base the limits on measurements and the database's connection budget, give each request an overall deadline, and export the waiting and rejection counts as metrics.

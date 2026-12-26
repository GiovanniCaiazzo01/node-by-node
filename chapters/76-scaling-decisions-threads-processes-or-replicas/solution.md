# Solution — Scale the budget with the number of pools

The key is to count **each independent pool that could open connections**. In the [reference code](./solution.mjs), `configured = poolCount * poolLimit`. Subtract the reserved connection allowance from the exercise's database limit before comparing:

```js
const configured = poolCount * poolLimit;
const available = databaseLimit - reserved;
return { configured, available, fits: configured <= available, headroom: available - configured };
```

Validate inputs before multiplication. Without the safe-integer check, a very large multiplication could lose precision. The [broken starter](./starter.mjs) uses only `poolLimit`, undercounting the demand from other processes. That mistaken calculation reports that the three-process plan fits, although 30 configured slots exceed 26 available slots.

```sh
node check.mjs solution.mjs # expected exit 0
node check.mjs starter.mjs  # expected exit 1 for missing pool multiplier
node --test scaling.test.mjs
```

This model has limits. A pool *maximum* is not a promise every connection is already open. A real database has reserved slots, other services, transaction cost and CPU/IO constraints. A process with two Worker threads may use one pool in the main thread or create separate pools in Workers; **count actual pool owners**, not abstract workers. Choosing a smaller pool, admitting less work or improving slow queries might be better than adding processes. Never change a shared database's connection limit based only on this exercise. Compare live pool metrics and database evidence when those services are available.

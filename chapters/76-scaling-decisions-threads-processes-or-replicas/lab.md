# Lab — Account for every connection pool

Your Support Desk starts with one Node process and one `pg` pool. After a scaling change, three independently running instances each create a pool with the same limit. An engineer checks only the limit of **one** pool and concludes that the database still has spare connections.

Make the correction in `answer.mjs`, a copy of [`starter.mjs`](./starter.mjs). Keep the signature `assessPoolBudget({ poolCount, poolLimit, databaseLimit, reserved })` and return `{ configured, available, fits, headroom }`.

- `poolCount` is the number of independently configured pools, **not** a count of Worker threads or replicas unless each owns a pool.
- `poolLimit` is the maximum connections in each pool. `databaseLimit` is this exercise's connection ceiling. `reserved` is capacity for other users and administration.
- `configured` is the total *possible* configured connection slots. `available` excludes reserved connections; `headroom` may be negative. `fits` is true when configured is at most available.
- Require safe integers. Counts and limits must be positive; `reserved` may be zero but must be below `databaseLimit`. Reject multiplication overflow with `RangeError`.

Use the reproducible cases: three pools of 10, a limit of 32 and six reserved connections must yield **30 configured**, **26 available**, **-4 headroom** and `fits: false`. Two pools of four with 10 total and two reserved must fit *exactly*.

From this chapter directory, create the copy and run the checker.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs # intended failure before the fix
node --test scaling.test.mjs
```

After editing, rerun `node check.mjs ./answer.mjs`. Keep the original starter as the failing comparison. The checker also tries a zero reserve and a budget with one connection left. It rejects fractional, negative and unsafe capacity values, and a reserve that leaves zero or fewer connections.

When it passes, compare with [the explained solution](./solution.md) and [reference implementation](./solution.mjs). Explain in a few sentences why another replica can make database contention worse even if there are more CPU cores. This is a **planning calculation**: configured slots are not measured concurrent connections, and neither the database server's actual configuration nor application throughput is tested here.

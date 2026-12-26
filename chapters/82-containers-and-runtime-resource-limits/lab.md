# Lab — choose a safe starting Worker count

A Support Desk report service is deployed with a Linux CPU quota of `150000 100000`, an operator maximum of 6 Workers and a parallelism estimate of 8. The estimate is that high because this older runtime ignores the quota. Its existing policy rounds 1.5 CPU worth of time **up** to two Workers.

1. Copy `starter.mjs` to `answer.mjs` (do not edit the original).
2. Implement `chooseWorkerCount({ availableParallelism, configuredCap, cpuMax })`. Import `cpuQuotaCores` from `capacity.mjs`; do not rewrite the kernel-file parser.
3. This exercise's starting policy uses the lower of the operator cap, `availableParallelism`, and a CPU-quota count rounded **down**. Keep at least one Worker when the quota is smaller than one CPU. For `cpuMax: null` or `max 100000`, use the other two limits.
4. Require `availableParallelism` and `configuredCap` to be positive safe integers. Reject malformed `cpuMax` through the parser. Do not silently treat corrupt quota data as unlimited.
5. Run the checker and explain why a correct one-Worker answer under a 1.5-CPU quota is **not proof** that one Worker is always fastest.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs    # exit 0
node check.mjs ./starter.mjs     # exit 1: 1.5 CPU rounded up
node check.mjs                   # exit 2: usage
```

**Pass criteria.** The checker tries quotas with different periods and expects one Worker for a 1.5 or 0.5 CPU quota and three for a 3 CPU quota. Without a quota, the lower OS estimate or operator cap must still win. Malformed inputs must throw, including fractional or unsafe Worker counts and an unlimited quota with an invalid period. The checker loads a candidate as executable JavaScript. Run it with a file you trust.

A memory limit is not a per-thread memory guarantee. Explain why an additional experiment measuring total process memory, CPU throttling and successful work under load would be required before choosing a production pool size.

# Explained solution — start conservatively, then measure

See [solution.mjs](./solution.mjs), which exports the implementation in [capacity.mjs](./capacity.mjs).

The decision has three ceilings. `availableParallelism` is Node's estimate of useful parallel work, which may or may not already include the quota, `configuredCap` is the operator's explicit limit, and `cpu.max` is a Linux bandwidth quota when cgroup v2 makes it visible. A quota of `150000 100000` means **1.5 CPU-seconds of running time per second**, not two dedicated physical cores.

We choose `Math.floor(quota)` rather than `Math.ceil(quota)` to avoid starting above a fractional CPU ceiling. `Math.max(1, ...)` keeps one Worker for a 0.5-CPU quota. This does not make that Worker run at full speed: the kernel can still throttle the process. The final `Math.min(...)` respects both the operating-system estimate and the operator cap.

Before selecting slots, validate all integers. Malformed quota text must not turn into “unlimited” or `NaN`. A missing cgroup v2 file is represented as `null`, which means *unknown here*, not unlimited. The `max` token genuinely represents no limit in that particular cgroup's `cpu.max`, but ancestor limits and other competition can still apply.

The starter uses `Math.ceil(1.5)`, yielding two Workers; the checker rejects that case. The solution also rejects invalid caps rather than accepting zero or fractional Workers. **A CPU quota is a time budget, not an exclusive allocation or a full capacity model.** Memory pressure, Worker memory overhead, other processes, and measured queueing still matter. Measure each Worker's memory use before you derive a count from the memory limit.

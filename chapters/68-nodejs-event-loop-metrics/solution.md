# Explained solution — Keep the measurement meanings distinct

The reference implementation is [`solution.mjs`](./solution.mjs). It is a small **pure function** that does no timing, so a test can supply known readings and check the arithmetic exactly.

`delay.count > 0` is checked before calling `percentile(95)` or reading `max`. With no samples, a zero-millisecond result would be misleading. The histogram readings are **nanoseconds**, so both percentile and maximum are divided by `1_000_000` to get milliseconds. The function reports the histogram as it is, so each value still includes the monitor's sampling interval. The p95 is not the p95 response time from Chapter 67.

`elu.utilization` is a **fraction of observed event-loop time**. Multiplying by 100 gives its percentage. `cpu.user` and `cpu.system` are separate **process CPU microsecond** counters for the measured interval. Dividing their sum by `wallMs * 1_000` gives process CPU time divided by elapsed time, as a percentage. This number can exceed 100% for multiple CPU threads and is not the same as the operating system's machine-wide CPU percentage.

Checking a positive finite `wallMs` prevents division by zero or nonsensical results. We also reject negative or fractional sample counts instead of quietly treating them as measured data.

Run the reference checker, then the broken starter:

```sh
node check.mjs solution.mjs   # should succeed
node check.mjs starter.mjs    # should fail on nanosecond-to-millisecond conversion
node check.mjs                # usage error, exit 2
```

The checker validates **unit handling and contract logic**; real event-loop sampling is covered separately by `node --test metrics.test.mjs`.

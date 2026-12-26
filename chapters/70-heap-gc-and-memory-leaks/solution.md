# Explained solution — `finally` owns the cleanup

The complete implementation is in [`solution.mjs`](./solution.mjs). Its `Map` represents **currently active work**, not history. Each entry holds a request's note for only as long as the operation is unsettled.

`run()` first checks the ID, UTF-8 payload budget and function argument. It then checks duplicate IDs and capacity. These checks occur **before** the `Map` takes ownership. Otherwise an invalid request could consume memory without ever starting work.

The important part is:

```js
active.set(id, { payload });
try {
  return await work();
} finally {
  active.delete(id);
}
```

The `await` is intentional: it keeps control inside `try` until a returned Promise has settled. `finally` runs on success, a synchronous throw, or an asynchronous rejection. It does not swallow the error. This avoids the starter's bug, where deleting after `await` is skipped whenever `work()` rejects.

A truly hung Promise remains active and consumes one slot. This lab bounds the number and byte size of active entries, but does not provide a timeout or cancel the underlying work. Chapter 10 explains cancellation; a production service needs a separate, explicit deadline policy and correct response cleanup.

The checker observes the map through `activeIds()`. It does **not** prove the garbage collector has reclaimed anything. Another reference could still keep the same payload reachable. To investigate an actual service, combine request counts and memory trends with a cautiously collected heap snapshot; do not infer a leak from RSS alone.

```sh
node check.mjs solution.mjs  # PASS, exit 0 if requirements hold
node check.mjs starter.mjs   # FAIL, exit 1 for rejected requests
node check.mjs               # usage, exit 2
```

# Explained solution — Filter, then rotate

The mistake is not the modulo operator. It is **which set** the operator rotates over. Modulo selects an index in a particular array. If that array contains an unavailable backend, the algorithm will eventually choose it.

The [reference answer](./solution.mjs) uses the same [routing policy](./routing.mjs) as the proxy. The policy visits every array slot and validates each replica before adding ready entries to a new array. An empty slot yields `undefined` and fails validation. The original array and its objects stay intact.

```js
if (ready.length === 0) return { replica: null, nextCursor: cursor };
if (cursor === Number.MAX_SAFE_INTEGER) throw new RangeError('No safe next cursor');
return { replica: ready[cursor % ready.length], nextCursor: cursor + 1 };
```

The empty case comes **before** modulo: dividing by zero would produce `NaN`, which cannot index an array. Keeping the cursor unchanged means that a failed selection does not pretend to have routed work. Returning the original replica object also preserves any private metadata the proxy needs without copying it into the public HTTP response.

Run:

```sh
node check.mjs solution.mjs  # expected exit 0
node check.mjs starter.mjs   # expected exit 1 (unready backend)
node check.mjs               # expected exit 2 (usage)
```

Even with perfect selection, a replica may stop between probe and request. The [proxy](./proxy.mjs) makes that visible as HTTP 502. A real balancer adds further decisions on top of this rule, such as weights, how stale health data may be and how to drain a replica.

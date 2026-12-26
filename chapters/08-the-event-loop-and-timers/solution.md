# Solution: let I/O finish before scheduling follow-ups

Attempt [the lab](./lab.md) before reading [solution.js](./solution.js). The key point is that **both follow-up functions must be registered inside the successful file callback**. Neither should be registered before the read completes or after an error.

```js
console.log('3. Read ticket #' + ticket.id);
setTimeout(() => console.log('5. Timer: follow-up'), 0);
setImmediate(() => console.log('4. Check: ready to show ticket'));
```

In this file-I/O context, check-phase callbacks run before newly scheduled timers, even though the timer is registered first. The file callback itself returns before either follow-up runs. This result does not imply a fixed ordering when both callbacks are scheduled at the top level.

The full solution checks the argument count *before* requesting I/O. It prints two lines while the read is pending. It handles `readFile` errors using the first callback argument, catches `JSON.parse` failures **inside** that callback, and sets `process.exitCode = 1`. Both error branches return without scheduling any follow-up.

```sh
node solution.js ./fixtures/open-ticket.json
node solution.js ./fixtures/not-found.json
node check.mjs ./solution.js
```

Using the actual JSON ID matters: the checker also creates a new ticket. In a real API, you would validate all parsed fields, not just assume the JSON represents a valid ticket. This exercise is about scheduling. Cancellation and bounded work arrive in [chapter 10](../10-cancellation-and-bounded-concurrency/README.md).

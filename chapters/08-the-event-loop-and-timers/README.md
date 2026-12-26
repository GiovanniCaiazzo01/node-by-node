# 8. The event loop and timers

A support agent asks Node.js to read a ticket while the rest of the application has other work to do. Why can the application keep going, and when will the file callback actually run? Why can't a zero-delay timer interrupt a busy function?

The **event loop** chooses which ready JavaScript callback gets to run next. This chapter uses a file read, `setImmediate()` and `setTimeout()` to show which orderings you can rely on and which you cannot.

## 8.1 The script continues while I/O is pending

In [chapter 6](../06-callbacks-and-error-first-apis/README.md), `readFile` used an error-first callback. In [chapter 7](../07-promises-and-async-await/README.md), `await` let us write similar behavior with promises. Both approaches let other JavaScript run while asynchronous work is outstanding.

From the repository root, run [example.js](./example.js):

```sh
cd chapters/08-the-event-loop-and-timers
npm start
```

Expected output:

```text
1. Request ticket file
2. Continue synchronous work
3. File callback: ticket #42
4. Immediate after I/O
5. Timer after I/O
```

`readFile` registers a callback and asks Node.js to perform the read. The script then prints line 2. Only after the read completes does the JavaScript callback print line 3. The read itself happens on a thread in a native worker pool provided by **libuv**, the C library behind the event loop. The callback runs on the main JavaScript thread.

## 8.2 Poll, check and timers

The event loop repeats a series of **phases**, each devoted to one kind of work. Three matter here:

- **Poll** runs most I/O callbacks, including our completed file read.
- **Check** runs callbacks scheduled with `setImmediate()`.
- **Timers** runs `setTimeout()` and `setInterval()` callbacks whose delay has passed.

```mermaid
flowchart LR
  P["Poll: I/O callbacks"] --> C["Check: setImmediate"]
  C --> T["Timers: setTimeout, setInterval"]
  T --> P
```

The diagram leaves out a few internal phases. Follow the arrows from poll: check comes before timers.

At the end of the file callback in [example.js](./example.js), we write:

```js
console.log('3. File callback: ticket #' + ticket.id);
setTimeout(() => console.log('5. Timer after I/O'), 0);
setImmediate(() => console.log('4. Immediate after I/O'));
```

Both callbacks are registered inside the file callback, which runs in the poll phase. The loop reaches check next, so the immediate runs before the timer, even though the timer was registered first.

Now run [top-level.js](./top-level.js):

```sh
node top-level.js
```

Run it several times. Both `timeout` and `immediate` appear, but their order can change. Node.js checks for due timers once before it enters the loop. If the timer is already due at that moment, it runs first; otherwise the immediate does. Do not rely on either order at top level.

Whether the timer is due is a close race because Node.js turns a delay of `0` into **1 ms**. Every timer delay is a minimum, not an appointment: other work can make the callback run later.

## 8.3 A ready timer still has to wait

Run [late-timer.js](./late-timer.js):

```sh
node late-timer.js
```

The three lines appear in this order:

```text
1. Schedule a timer
2. Synchronous work finishes
3. Timer callback runs
```

A busy loop keeps JavaScript occupied for roughly 30 milliseconds. The timer was due after 1, but it cannot interrupt running code. It has to wait until JavaScript returns control to the event loop.

In a server, the same thing happens when one request parses a huge JSON body or runs a long calculation: every other request waits. Making that function `async` does not help, because the work still runs on the same thread. [Chapter 18](../18-worker-threads-and-cpu-bound-work/README.md) shows how to move it.

## 8.4 Practice

Complete [the lab](./lab.md) before checking the [explained solution](./solution.md). You will read a ticket and schedule follow-up work only on success. Missing files and invalid JSON must not accidentally schedule successful follow-ups.

```sh
npm test
node check.mjs ./solution.js
# After implementing your own answer:
node check.mjs ./lab-answer.js
```

**Recap:** the event loop runs one callback at a time, phase by phase. A timer delay says when a callback becomes eligible, not when it runs. Next, [chapter 9](../09-microtasks-nexttick-and-starvation/README.md) looks at the work Node.js squeezes in between those callbacks.

[Previous chapter](../07-promises-and-async-await/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../09-microtasks-nexttick-and-starvation/README.md)

## Further reading

- [The Node.js event loop](https://nodejs.org/learn/asynchronous-work/event-loop-timers-and-nexttick): all the phases, in order
- [Timers API](https://nodejs.org/api/timers.html): `setTimeout()`, `setImmediate()` and their limits
- [Don't block the event loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop): what long synchronous work costs a server

[Verification record](../../docs/verification/08-the-event-loop-and-timers.md)

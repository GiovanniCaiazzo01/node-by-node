# 7. Promises and async/await

A support agent wants to show two saved tickets. With the callbacks from [chapter 6](../06-callbacks-and-error-first-apis/README.md), each read needs a function to receive its result. How can we wait for both results, handle a failure once, and keep the program readable?

A **Promise** represents an operation's eventual result. This chapter uses promises and `async`/`await` to read two ticket files, first one after the other and then at the same time.

## 7.1 A result that arrives later

A Promise may be *pending* while work is unfinished. It becomes *fulfilled* with a value or *rejected* with a reason (often an `Error`). Either outcome is called *settled*. Wrapping CPU-heavy JavaScript in a Promise does not move it to another thread.

Compare the callback reader from the previous chapter with [read-ticket.js](./read-ticket.js):

```js
import { readFile } from 'node:fs/promises';

export async function readTicket(filePath) {
  const text = await readFile(filePath, 'utf8');
  return JSON.parse(text);
}
```

`readFile` returns a Promise. With `'utf8'` the successful result is a string. `await` suspends this async function while the read is pending. The rest of the process keeps running. After the read, `JSON.parse` runs as ordinary JavaScript and the function returns a ticket.

Calling `readTicket(path)` returns a Promise immediately, not a ticket. If the read fails (for example, the file is missing), the returned Promise rejects. If the JSON is malformed, `JSON.parse` throws, and the async function's returned Promise rejects. A successful `return` fulfills the Promise with a ticket.

You can consume a Promise using `.then()` and `.catch()`. From this chapter directory:

```js
readTicket('./fixtures/open-ticket.json')
  .then((ticket) => console.log(ticket.title))
  .catch((error) => console.error(error.code ?? error.name));
```

Or use `try/catch` around `await` within an async function (or at the top level of an ES module):

```js
try {
  const ticket = await readTicket('./fixtures/open-ticket.json');
  console.log(ticket.title);
} catch (error) {
  console.error(error.code ?? error.name);
}
```

Both styles need error handling. If nothing handles a rejection, Node.js prints the error and exits with status `1` by default.

## 7.2 Start independent work before waiting

These reads are **sequential**. The second does not even start until the first finishes:

```js
const first = await readTicket(firstPath);
const second = await readTicket(secondPath);
```

But our two ticket files are independent. We can start both and wait for their combined outcome:

```js
const tickets = await Promise.all([
  readTicket(firstPath),
  readTicket(secondPath),
]);
```

`Promise.all()` returns another Promise. It fulfills only when all inputs fulfill, returning values **in input order**, even when their completion order differs. If any input rejects, the combined Promise rejects with the first rejection reason.

Why not start both promises and then `await` them one at a time? If the second rejects while you are still waiting for the first, nothing is handling that rejection yet, and Node.js ends the process. `Promise.all()` handles both from the start.

Try the runnable [example.js](./example.js):

```sh
cd chapters/07-promises-and-async-await
npm start
```

Expected stdout:

```text
1. Request both tickets
2. Continue while the reads are pending
3. Tickets in input order: #42, #17
```

Both reads start before the second log line. Either file may finish first, but the IDs still print in input order.

## 7.3 One failure, one report

The [reference CLI](./solution.js) reads two tickets and prints both only **after** both succeed:

```sh
node solution.js ./fixtures/open-ticket.json ./fixtures/resolved-ticket.json
node solution.js ./fixtures/open-ticket.json ./fixtures/does-not-exist.json
node solution.js ./fixtures/malformed.json ./fixtures/resolved-ticket.json
```

The first command prints `#42 [open] Cannot sign in` and `#17 [resolved] Invoice updated`. The second writes `Could not load tickets: ENOENT` to stderr with exit status `1`. The third writes `Could not load tickets: SyntaxError` with status `1`. In POSIX shells, inspect `echo $?` immediately afterward.

This command never prints a partial list: it reports both tickets or an error. But when `Promise.all()` rejects, it does **not** cancel the operations already started. The other read still runs to completion. For collecting every success and failure, look up `Promise.allSettled()`; cancellation and bounded concurrency belong to [chapter 10](../10-cancellation-and-bounded-concurrency/README.md).

With two files, starting everything at once is fine. With two thousand, it is not, and chapter 10 adds a limit.

## 7.4 Practice

Complete [the lab](./lab.md) before reading the [explained solution](./solution.md). Your command must accept exactly two file paths, preserve argument order, and report errors **without printing a partial success**.

```sh
npm test
node check.mjs ./solution.js
```

After writing `lab-answer.js`, run `node check.mjs ./lab-answer.js`.

**Recap:** awaiting each operation before starting the next makes them sequential. `Promise.all()` starts nothing itself; it waits for work you have already started, returns results in input order, and rejects on the first failure without cancelling the rest.

[Previous chapter](../06-callbacks-and-error-first-apis/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../08-the-event-loop-and-timers/README.md)

## Further reading

- [MDN: async function](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function): return values, `await` and concurrent starts
- [MDN: Promise.all()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all) and [Promise.allSettled()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled)
- [`fsPromises.readFile`](https://nodejs.org/api/fs.html#fspromisesreadfilepath-options)
- [`unhandledRejection`](https://nodejs.org/api/process.html#event-unhandledrejection): what Node.js does when nobody handles a rejection

[Verification record](../../docs/verification/07-promises-and-async-await.md)

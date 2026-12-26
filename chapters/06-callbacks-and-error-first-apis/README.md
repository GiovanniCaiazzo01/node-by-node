# 6. Callbacks and error-first APIs

A support agent needs to read a saved ticket before deciding what to do next. Reading a file takes time. A program that waits for every file before doing anything else wastes that time. How can we ask Node.js to read a file and tell us when the result is ready?

In this chapter you will use a **callback**: a function you give to another function so it can report a result later. You will also learn the **error-first convention**, which lets the same callback report either success or failure.

## 6.1 Give Node.js a function to call later

Open [example.js](./example.js). Its important lines are:

```js
console.log('1. Request the ticket');
readTicket(file, (error, ticket) => {
  if (error) {
    console.error(`Could not load ticket: ${error.code ?? error.name}`);
    process.exitCode = 1;
    return;
  }

  console.log(`3. Ticket #${ticket.id}: ${ticket.title}`);
});
console.log('2. Continue running this script');
```

The function `(error, ticket) => { ... }` is the callback. `readTicket` receives it as an argument. `readTicket` itself returns nothing. The callback runs after the file read finishes.

The callback may run with a ticket or an error. We check the error first. If the read worked, the callback prints the ticket's title. The line after the call does not wait for that print.

From the repository root:

```sh
cd chapters/06-callbacks-and-error-first-apis
npm start
```

Expected output:

```text
1. Request the ticket
2. Continue running this script
3. Ticket #42: Cannot sign in
```

This order matters. Calling `readTicket` starts an asynchronous operation, and JavaScript continues to the second log. The file callback runs afterward. If you start several reads, though, their callbacks can run in any order. [Chapter 8](../08-the-event-loop-and-timers/README.md) explains how Node.js chooses what runs next.

## 6.2 Read the file with an error-first callback

Look at [read-ticket.js](./read-ticket.js):

```js
import { readFile } from 'node:fs';

export function readTicket(filePath, callback) {
  readFile(filePath, 'utf8', (error, text) => {
    if (error) {
      callback(error);
      return;
    }

    let ticket;
    try {
      ticket = JSON.parse(text);
    } catch (parseError) {
      callback(parseError);
      return;
    }

    callback(null, ticket);
  });
}
```

`node:fs` provides filesystem functions. `readFile(path, 'utf8', callback)` reads the whole file and eventually calls its callback with `(error, text)`. When the read succeeds, `'utf8'` makes `text` a string rather than a raw byte buffer. A missing file reports an error such as `ENOENT` through the **first** argument.

The `readTicket` function adapts that result into a more useful shape: **`callback(error)` on failure, `callback(null, ticket)` on success**. Passing `null` in the first position tells the caller that there was no error. The `return` after each failure prevents a second callback invocation. Most callback-based Node.js APIs follow this convention.

The `JSON.parse` step happens after the file has been read. Parsing is ordinary synchronous JavaScript work, so a malformed document **throws** a `SyntaxError`. We catch it *inside the file callback* and report it using the same error-first convention. The caller can then handle file errors and parsing errors in one place.

Notice that `callback(null, ticket)` sits outside the `try` block. If it were inside and the caller's callback threw, our `catch` would call the same callback a second time, with an error that had nothing to do with parsing.

## 6.3 Two failures, one place to handle them

Try these separately:

```sh
node solution.js ./fixtures/does-not-exist.json
node solution.js ./fixtures/malformed.json
```

The first command writes `Could not load ticket: ENOENT` to stderr; the second writes `Could not load ticket: SyntaxError`. Both use exit code `1` and print no ticket. Run `echo $?` after either command in a POSIX shell to see the status.

Why not wrap the call to `readFile` in an outer `try/catch` and throw from the callback? By the time an asynchronous file callback runs, the surrounding call has already returned. An outer `try/catch` around that call cannot catch an exception thrown **later inside the callback**. Handle the callback's `error` argument instead, and catch `JSON.parse` at the point where it executes.

A different error can happen **before** the operation is scheduled, while the surrounding code is still running. `readFile`, for example, throws immediately if you forget the callback. An outer `try/catch` does catch that one.

## 6.4 A callback is a contract

An error-first callback has two paths. On success you receive a value; on failure you receive an error. When writing your own helper, aim to invoke the callback **once per request**, including when parsing fails. Calling it twice can make callers send duplicate output or attempt the same work twice.

`readFile` loads the entire file into memory. That is fine for a tiny ticket, but not for files of unknown size; [chapter 15](../15-streams-and-backpressure/README.md) introduces streams for those. We also have not checked that the parsed JSON is really a ticket.

You will meet callback APIs throughout Node.js and older packages. In the next chapter, **promises** and `async`/`await` express the same sequence with less nesting.

## 6.5 Practice and recap

Complete [the lab](./lab.md) using the provided helper. Then compare [the separate explanation and solution](./solution.md). The lab asks you to print a successful ticket summary, handle a missing file, and reject malformed JSON without trying to use an undefined ticket.

Run the chapter checks:

```sh
npm test
node check.mjs ./solution.js
```

To check your own work, create `lab-answer.js` and run `node check.mjs ./lab-answer.js`.

**Recap:** in Node.js's error-first pattern, inspect the first argument before using the second. The callback runs after the surrounding code has returned, so an outer `try/catch` cannot see its errors. Report failures through the callback, exactly once.

[Previous chapter](../05-processes-and-configuration/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../07-promises-and-async-await/README.md)

## Further reading

- [`fs.readFile`](https://nodejs.org/api/fs.html#fsreadfilepath-options-callback): the callback API used here
- [Error propagation and interception](https://nodejs.org/api/errors.html#error-propagation-and-interception): how synchronous, callback and Promise APIs report errors
- [Asynchronous flow control](https://nodejs.org/learn/asynchronous-work/asynchronous-flow-control): what happens when callbacks nest

[Verification record](../../docs/verification/06-callbacks-and-error-first-apis.md)

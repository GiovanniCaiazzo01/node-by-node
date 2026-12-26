# Lab: schedule follow-ups after reading a ticket

A support agent wants to display a ticket and arrange two callbacks after the file has been read. Write `lab-answer.js` in this directory. Use the callback-based `readFile` from `node:fs`, with `'utf8'` and the error-first pattern from [chapter 6](../06-callbacks-and-error-first-apis/README.md).

Accept **exactly one** file path argument. Before calling `readFile`, print `1. Started ticket read`. Immediately after starting the read, print `2. Doing other work`. When the file contains valid JSON, print the ID from that file as `3. Read ticket #42` (or another ID), then register **both** a `setImmediate()` callback printing `4. Check: ready to show ticket` and a `setTimeout(..., 0)` callback printing `5. Timer: follow-up` from *inside* the read callback.

Required stdout for `./fixtures/open-ticket.json`:

```text
1. Started ticket read
2. Doing other work
3. Read ticket #42
4. Check: ready to show ticket
5. Timer: follow-up
```

For `resolved-ticket.json`, the third line must use `#17`. For a missing file, print only the first two lines to stdout, then `Could not load ticket: ENOENT` on stderr and exit status `1`. For malformed JSON, use the same behavior with `SyntaxError`. **Do not schedule either follow-up after failure.** Missing or extra arguments must print nothing to stdout, send `Usage: node lab-answer.js <ticket-file>` to stderr, and exit with status `2`.

Use `process.exitCode` rather than `process.exit()`. Do not use synchronous I/O, external dependencies, sleeps, or fixed assumptions about top-level timeout/immediate order.

```sh
node lab-answer.js ./fixtures/open-ticket.json
node lab-answer.js ./fixtures/resolved-ticket.json
node lab-answer.js ./fixtures/not-found.json
node lab-answer.js ./fixtures/malformed.json
node lab-answer.js
node check.mjs ./lab-answer.js
```

The checker executes your script in a child process, including with a newly generated ticket. Run only code you trust. Compare the [separate explanation](./solution.md) after completing the exercise. Why can't a zero-delay timer interrupt the file callback?

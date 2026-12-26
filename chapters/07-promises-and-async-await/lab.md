# Lab: load two tickets with promises

A support agent needs a command to display two saved tickets. If either file is unavailable or invalid JSON, the command should not show a partial result.

Create `lab-answer.js` **in this chapter directory**. Import `readTicket` from [read-ticket.js](./read-ticket.js), accept exactly two file paths from `process.argv`, and use `Promise.all()` so both reads start before you show results. Catch rejection using `try/catch` with `await`. Do not modify the helper, fixtures or checker. Do not use callback-based reads, `readFileSync` or `process.exit()`.

The command's required behavior:

- Two valid files: print `#42 [open] Cannot sign in` and `#17 [resolved] Invoice updated`, each on its own line, **in argument order**. Nothing to stderr; exit status `0`.
- Missing file: print `Could not load tickets: ENOENT` to stderr, nothing to stdout; exit status `1`.
- Malformed JSON: print `Could not load tickets: SyntaxError` to stderr, nothing to stdout; exit status `1`.
- Missing or extra arguments: print `Usage: node lab-answer.js <first-ticket> <second-ticket>` to stderr, nothing to stdout; exit status `2`.

Use `error.code ?? error.name` as the failure label and `process.exitCode` to set failure status. Do not print the first ticket before the second has succeeded.

```sh
node lab-answer.js ./fixtures/open-ticket.json ./fixtures/resolved-ticket.json
node lab-answer.js ./fixtures/resolved-ticket.json ./fixtures/open-ticket.json
node lab-answer.js ./fixtures/open-ticket.json ./fixtures/does-not-exist.json
node lab-answer.js ./fixtures/malformed.json ./fixtures/resolved-ticket.json
node lab-answer.js
node check.mjs ./lab-answer.js
```

The checker executes your script, so supply only code you trust. It holds the two fixture reads until both have started, which lets it detect sequential reads even when the output matches. Compare the [separate solution](./solution.md) afterward. Why does rejection of `Promise.all()` **not** imply the other read has stopped?

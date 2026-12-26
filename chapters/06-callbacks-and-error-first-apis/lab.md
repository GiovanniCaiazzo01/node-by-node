# Lab: print a ticket summary with a callback

A support agent wants a tiny command that reads a ticket saved as JSON and prints one line. You already have a function that reads the file and reports errors through a callback. Write the command that uses it correctly.

Create `lab-answer.js` **in this chapter directory**. Use `readTicket` from [read-ticket.js](./read-ticket.js), `process.argv[2]` for the input path, and `process.exitCode` for failures. Do not change `read-ticket.js`, either fixture, or the checker. Do not use promises, `async`/`await`, or `readFileSync` for this lab.

The command must follow this contract:

- If no file argument is present, write `Usage: node lab-answer.js <ticket-file>` to stderr, nothing to stdout, and finish with exit status **2**.
- If the file contains a valid ticket, write exactly `#42 [open] Cannot sign in` followed by a newline to stdout, nothing to stderr, and finish with status **0**.
- If the file is missing, write `Could not load ticket: ENOENT` to stderr, nothing to stdout, and finish with status **1**.
- If the JSON is malformed, write `Could not load ticket: SyntaxError` to stderr, nothing to stdout, and finish with status **1**.

Call the provided function as `readTicket(path, (error, ticket) => { ... })`. Check `error` before using `ticket`, and return after reporting an error. For the error label, use `error.code ?? error.name`: filesystem errors commonly have a stable `code`, while parsing failures have a name. This is an exercise in **propagating failures**, not in validating arbitrary ticket objects.

From this directory, try:

```sh
node lab-answer.js ./fixtures/open-ticket.json
node lab-answer.js ./fixtures/does-not-exist.json
node lab-answer.js ./fixtures/malformed.json
node lab-answer.js
node check.mjs ./lab-answer.js
```

The last command runs the same checks against your file. The checker **executes** the path you supply, so use only code you trust. Compare your approach with [the separate solution](./solution.md) afterward. What would go wrong if you printed a ticket without checking `error` first?

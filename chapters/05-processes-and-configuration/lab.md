# Lab: print a safe ticket-batch plan

The queue worker from this chapter needs a preview command that explains what it *would* process. Your job is to write that command without opening a socket or changing a ticket.

In this directory, create `lab-answer.js`. You may use `import process from 'node:process'` and the existing `readConfig` function from `./config.js`. Do not edit `config.js`, `example.js`, `worker.js`, or the checker.

Your program must read `process.env` and print exactly one line on success, for example:

```text
Plan for Help Desk: 7 ticket(s); dry run: no
```

With only `SUPPORT_DESK_NAME=Small queue`, it should instead print:

```text
Plan for Small queue: 3 ticket(s); dry run: yes
```

Use the existing parser's rules: the queue name is required, batch size defaults to 3 and must be 1–20, and dry-run defaults to true and only accepts the lowercase strings `true` or `false`. On invalid configuration, print a message beginning with `Configuration error: ` to **stderr**, print nothing to stdout, and set exit code `1` without calling `process.exit()`.

The command must not print any other environment variables, including private tokens that may happen to be present. It should not start background work or depend on network access.

Try these commands (from this chapter directory):

```sh
SUPPORT_DESK_NAME='Help Desk' BATCH_SIZE=7 DRY_RUN=false node lab-answer.js
SUPPORT_DESK_NAME='Small queue' node lab-answer.js
SUPPORT_DESK_NAME='Help Desk' BATCH_SIZE=21 node lab-answer.js
node check.mjs ./lab-answer.js
```

The third command should fail with exit status `1`. A green checker must also reject a missing queue name and `DRY_RUN=YES`. After trying the exercise, compare [the reference solution](./solution.md). Explain to yourself why the parser returns a number and boolean instead of leaving everything as environment strings.

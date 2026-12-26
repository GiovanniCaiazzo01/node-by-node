# Laboratory — Compose a report from two modules

You are adding a small report for a support ticket that has already been resolved. The formatting and status text already exist; reuse them rather than copying their logic into a new file.

## Your task

From the repository root, create a fresh scratch copy:

```sh
practice=$(mktemp -d "${TMPDIR:-/tmp}/node-by-node-ch04.XXXXXX") &&
  cp -R chapters/04-modules-and-essential-typescript/. "$practice/" &&
  cd "$practice"
```

Each run creates a fresh directory. Run `pwd` to see where your work will be saved.

1. Create `lab-answer.js` as an ESM file. Import `formatTicket` and `needsAttention` from `./ticket.js` by name.
2. Import the function exported by `./legacy-status.cjs` through its default import. Choose a variable name that explains what the function does.
3. Construct the ticket `{ id: 18, status: 'resolved', title: 'Cannot log in' }` and use the imported functions to print **exactly** these lines, including the final newline:

   ```text
   #18 [resolved] Cannot log in — already handled
   Needs attention: false
   ```

4. Run `node lab-answer.js` and `node check.mjs ./lab-answer.js`. Your solution must use the imports rather than hard-code the final strings.
5. Predict why `import { formatTicket } from './ticket'` fails. Then explain why `import { statusNote } from './legacy-status.cjs'` fails in this example, although some other CommonJS modules can provide named imports.

## Success criteria

The two output lines match exactly. `node check.mjs ./lab-answer.js` prints the chapter's `PASS` line. Your explanation correctly distinguishes a local ESM filename from a CommonJS `module.exports` value.

For extra practice, change the ticket status to `open` and predict how **both** output lines would change before running the file.

Read the [separate solution](./solution.md) after attempting your answer.

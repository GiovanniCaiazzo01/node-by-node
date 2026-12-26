# Laboratory — Reproduce a support-desk project

Your teammate has cloned a small support-desk program and wants to format another ticket. Make the new command run from the project manifest, then show what a lockfile mismatch looks like.

## Your task

Work in a **scratch copy** so your experiments do not change the book's checked-in files. From the repository root:

```sh
practice=$(mktemp -d "${TMPDIR:-/tmp}/node-by-node-ch03.XXXXXX") &&
  cp -R chapters/03-npm-and-reproducible-projects/. "$practice/" &&
  cd "$practice" &&
  npm ci --offline --ignore-scripts --no-audit --no-fund
```

Each run creates a fresh directory. Run `pwd` to see where your work will be saved.

1. Make `lab-answer.mjs` print **exactly** `#18 [resolved] Cannot log in`, with a final newline. Reuse the installed `ticket-label` package; do not paste the formatted text directly into `console.log`.
2. Add a `lab` entry to `scripts` in `package.json` that runs your file using `node`.
3. Run `npm run lab`, then `node check.mjs ./lab-answer.mjs`. The checker also tries the saved reference solution by default, but passing your file tests *your* answer.
4. Run `npm ci --omit=dev --offline --ignore-scripts --no-audit --no-fund`, then `npm start`. Explain why the program still runs even though `ticket-inspect` is absent. Restore the full install afterward.
5. Back up `package.json`. Add a new dependency, `"unlocked-ticket-label": "file:./packages/ticket-label"`, **beside** the existing `ticket-label` entry; do not change the lockfile. Run `npm ci --offline --ignore-scripts --no-audit --no-fund`. Capture its nonzero exit status and the lock mismatch message. Restore the original manifest and run `npm ci` again to confirm a clean install.

Your written answer should explain which file describes requested packages, which file describes the resolved tree, why the latter is checked in, and when `npm install` should be used instead of `npm ci`. Also state one limitation of a lockfile.

## Success criteria

Your `npm run lab` prints the requested line, `node check.mjs ./lab-answer.mjs` finishes with the chapter's `PASS` message, an install without development dependencies still runs the ticket example, and the out-of-sync manifest fails before you restore it. Do not commit your scratch directory or its `node_modules/` folder.

Compare your work with the [separate solution](./solution.md) only after attempting it.

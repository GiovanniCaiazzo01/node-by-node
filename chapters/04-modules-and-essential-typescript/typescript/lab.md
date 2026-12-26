# Laboratory — Give a ticket a type

Your team wants to print a report for a resolved ticket without accidentally assigning an unknown status.

From the Chapter 4 directory, create a scratch copy and install the pinned compiler. The first install needs access to the npm registry.

```sh
practice=$(mktemp -d "${TMPDIR:-/tmp}/node-by-node-typescript.XXXXXX") &&
  cp -R typescript/src typescript/fixtures typescript/package*.json \
    typescript/tsconfig.json typescript/check.mjs "$practice/" &&
  cd "$practice" &&
  npm ci --ignore-scripts --no-audit --no-fund
```

## Task

1. Open `src/ticket.ts`. Read the `Ticket` and `TicketStatus` types. Notice that `status` is a constrained type.
2. Create `src/lab-answer.ts`. Import `formatTicket` and `needsAttention` from `./ticket.js`, and import `Ticket` with `import type` from that same path.
3. Declare a `Ticket` with `id: 28`, `status: 'resolved'`, and `title: 'Email notifications'`. Log two lines using the imported functions:

   ```text
   #28 [resolved] Email notifications
   Needs attention: false
   ```

4. Run `npm run typecheck`, `npm run build`, then `node dist/lab-answer.js`. The compiler includes every `.ts` file in `src/`.
5. Change the status to `'waiting'` and run `npm run typecheck`. Record the TypeScript error. Restore `'resolved'` and check again.
6. Explain why an `import type` is removed from the generated JavaScript, and why the successful type check cannot validate JSON received from a future HTTP request.

## Success criteria

The build emits `dist/lab-answer.js`, and running it prints the exact two lines above. The incorrect status causes the type checker to report an error; after fixing it, the check and build succeed. You can explain the difference between a compile-time type and a runtime value.

Compare your answer with [the separate solution](./solution.md) only after you try. This lab is a scratch-copy exercise: `npm test` checks the repository's reference solution, not your newly created file.

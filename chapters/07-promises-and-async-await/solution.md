# Solution: start both, print only after both succeed

Try [the lab](./lab.md) before reading [solution.js](./solution.js). The key idea is to await **one combined Promise** instead of printing each successful read as soon as it finishes.

```js
const tickets = await Promise.all([
  readTicket(firstPath),
  readTicket(secondPath),
]);

for (const ticket of tickets) {
  console.log(`#${ticket.id} [${ticket.status}] ${ticket.title}`);
}
```

Both `readTicket` calls start before `await`. On fulfillment, `Promise.all()` returns the tickets in argument order. If either read fails, the `await` raises the rejection, the surrounding `catch` runs and the printing loop is skipped.

The program first verifies **exactly two arguments**; this exercise assigns usage errors status `2`. For the file and JSON errors, the `catch` uses `error.code ?? error.name`: `ENOENT` is a filesystem code; `SyntaxError` is the parsing error's name. The exercise uses status `1` for either error. These codes are the CLI's documented contract, not universal Node.js categories.

```sh
node solution.js ./fixtures/open-ticket.json ./fixtures/resolved-ticket.json
node check.mjs ./solution.js
```

Reading the first file with `await` *before* starting the second would be correct if the second depended on the first, but needlessly sequential here. For a report that must include both success and failure details, `Promise.allSettled()` could suit the task better.

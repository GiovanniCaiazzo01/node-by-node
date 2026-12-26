# Solution — Compose a report from two modules

Try the [lab](./lab.md) before reading this page. One solution is in [solution.js](./solution.js):

```js
import { formatTicket, needsAttention } from './ticket.js';
import statusNote from './legacy-status.cjs';

const ticket = { id: 18, status: 'resolved', title: 'Cannot log in' };

console.log(`${formatTicket(ticket)} — ${statusNote(ticket.status)}`);
console.log(`Needs attention: ${needsAttention(ticket)}`);
```

`ticket.js` has two **named** exports, so the import uses braces and the exported names. `legacy-status.cjs` assigns a single function to `module.exports`, which becomes the ESM **default** import value. Calling the functions is enough; no copied formatting rules are needed in the report file.

The status is `resolved`, so `needsAttention(ticket)` returns `false`. `statusNote(ticket.status)` returns `already handled`. That produces the two requested lines.

To compare this solution with your own file, from the chapter directory or scratch copy run:

```sh
node solution.js
node check.mjs ./solution.js
node check.mjs ./lab-answer.js
```

The checker also tries two deliberate bad imports. Without `.js`, `./ticket` does not resolve as the local ESM file `ticket.js`. The named import from our CommonJS function fails because the file exports its function as the entire `module.exports` value, not as a detectable named export. Other CommonJS modules may expose names that Node.js can detect; use a default import when you need the full `module.exports` value.

One alternative is to have `ticket.js` export a single object as its default. That can be convenient for some APIs, but it is not necessary here. Named exports make the two imported operations visible at the call site. In both styles, renaming an export breaks its callers.

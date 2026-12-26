# Solution — Give a ticket a type

After completing the [lab](./lab.md), compare your `src/lab-answer.ts` to [src/solution.ts](./src/solution.ts):

```ts
import { formatTicket, needsAttention } from './ticket.js';
import type { Ticket } from './ticket.js';

const ticket: Ticket = { id: 28, status: 'resolved', title: 'Email notifications' };

console.log(formatTicket(ticket));
console.log(`Needs attention: ${needsAttention(ticket)}`);
```

The two normal imports are runtime functions. `Ticket` is used only for checking the shape of `ticket`, so `import type` makes its intent clear. The compiler removes that import rather than trying to load a non-existent JavaScript export.

The `TicketStatus` union permits only `'open'`, `'in_progress'`, or `'resolved'`. Assigning `'waiting'` is a type error. The `needsAttention` function returns `false` for `'resolved'`.

Once your scratch-copy lab compiles, run `node dist/lab-answer.js`. You can also run `npm test` to verify the book's own examples and the negative compiler fixtures.

A type assertion such as `JSON.parse(text) as Ticket` does **not** check the parsed data. See [src/unsafe.ts](./src/unsafe.ts): it compiles even though its JSON contains a status the type forbids. A later request-validation lesson will demonstrate checks at the boundary; types alone are not sufficient.

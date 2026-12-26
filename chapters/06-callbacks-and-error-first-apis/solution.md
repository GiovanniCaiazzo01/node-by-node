# Solution: handle both callback outcomes

Try [the lab](./lab.md) before reading this explanation. The [executable solution](./solution.js) uses the `readTicket` helper from the lesson rather than repeating file parsing.

```js
import process from 'node:process';
import { readTicket } from './read-ticket.js';

const filePath = process.argv[2];
if (!filePath) {
  console.error('Usage: node solution.js <ticket-file>');
  process.exitCode = 2;
} else {
  readTicket(filePath, (error, ticket) => {
    if (error) {
      console.error(`Could not load ticket: ${error.code ?? error.name}`);
      process.exitCode = 1;
      return;
    }

    console.log(`#${ticket.id} [${ticket.status}] ${ticket.title}`);
  });
}
```

We check the argument **before** asking Node.js to read anything. An absent argument is a command-usage problem, so this exercise gives it status `2`. The specific exit-code choice is part of our command's contract, not a general Node.js rule.

Inside the callback, the first argument is the error. An error means the second argument is not a usable ticket. The `return` stops the successful-output branch from running. We use `error.code` for filesystem errors such as `ENOENT`, falling back to `error.name` for `SyntaxError`. Unlike a full error message, these labels make the command's output predictable for this exercise.

Notice that we do not call `process.exit()` after scheduling the read. We set `process.exitCode` **inside the callback** if it fails, giving Node.js time to finish the file operation and flush the message. The successful path prints once.

Run the checked reference:

```sh
node solution.js ./fixtures/open-ticket.json
node check.mjs ./solution.js
```

A different implementation could perform `readFile` and `JSON.parse` directly in your command, but reusing `readTicket` keeps the error-first contract in one place.

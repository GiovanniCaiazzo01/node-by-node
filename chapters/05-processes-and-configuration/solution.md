# Solution: a ticket-batch plan

Try [the lab](./lab.md) first. The solution reuses [config.js](./config.js) rather than making a second parser with slightly different rules.

The complete reference command is [solution.js](./solution.js):

```js
import process from 'node:process';
import { readConfig } from './config.js';

try {
  const { name, batchSize, dryRun } = readConfig(process.env);
  console.log(`Plan for ${name}: ${batchSize} ticket(s); dry run: ${dryRun ? 'yes' : 'no'}`);
} catch (error) {
  console.error(`Configuration error: ${error.message}`);
  process.exitCode = 1;
}
```

`readConfig` converts the text values once. The command then handles **already validated** fields: a trimmed queue name, a number and a boolean. This makes the output code short enough to read at a glance.

The `try` block contains all successful output. On an invalid value, `readConfig` throws before that output happens. The `catch` block writes a useful error to stderr and sets a nonzero exit code, so another program can detect failure. It does not echo the raw environment or start work after failed validation.

Run the reference command:

```sh
SUPPORT_DESK_NAME='Help Desk' BATCH_SIZE=7 DRY_RUN=false node solution.js
node check.mjs ./solution.js
```

You could write your own validation in the command, but then two programs could disagree about accepted values. Sharing a small function is simpler here.

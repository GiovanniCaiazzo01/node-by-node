# Lab — Keep the right request ID after an `await`

Two Support Desk requests are active at the same time. They both log a ticket lookup after asynchronous work. Your job is to ensure that **each line keeps the ID of its own request**.

1. Copy `starter.mjs` to `my-answer.mjs`. Keep the export `createCorrelation({ write, makeId } = {})` returning `run(callback)`, `log(event, details)`, and `currentId()`.
2. `run` creates an ID by calling `makeId()` (or Node's `randomUUID()` by default), runs `callback(id)` in an isolated asynchronous context, and returns its result or Promise without hiding errors. `currentId()` returns that ID in the request, and `undefined` outside it. A nested run must restore the outer ID when it finishes.
3. The `log` method sends **one JSON string** to `write` and returns the corresponding object. Always include `level: 'info'` and an application-controlled `event`. Include `reqId` only when a context exists. You may include `ticketId` (positive safe integer) and `statusCode` (integer 100–599) if present. Ignore *all other* fields: a passed `authorization`, `cookie`, `body`, or error object must not be emitted.
4. Require `write`, `makeId` and `callback` to be functions. Require a generated ID containing only letters, numbers and hyphens (1–80 characters). Require an event matching a lowercase application label of 1–40 characters (letters, numbers, `.`, `_` and `-`, starting with a letter). Reject malformed fields before emitting any log.
5. Do not store the current request ID in one process-global variable. Do not copy untrusted caller-supplied IDs into logs. You may use `AsyncLocalStorage` from `node:async_hooks`.

```sh
cd chapters/71-structured-logs-and-request-correlation
test -e my-answer.mjs || cp starter.mjs my-answer.mjs
# Edit my-answer.mjs without opening the reference solution.
node check.mjs my-answer.mjs
node --test logs.test.mjs
```

The checker overlaps two requests and verifies their IDs. It also checks nested contexts, the original errors from callbacks, the JSON sent to `write`, the returned record and the field limits. It accepts any wording for validation errors. The starter fails due to **cross-request ID contamination**. Run the checker only on a trusted local file because it imports and executes it.

Continue to [the explained solution](./solution.md) after trying the exercise.

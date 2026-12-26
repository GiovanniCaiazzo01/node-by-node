# Lab — Save a ticket without leaving a half-written snapshot

A support-desk CLI updates a trusted local JSON file. A direct overwrite can leave the old file truncated if the process fails after opening it. Build a small replacement routine that writes a separate file first and releases its file handle even when a write fails.

Create `lab-answer.js` in this directory. Export this function:

```js
export async function saveTicket(directory, ticket) {
  // Return the absolute final file path after a successful save.
}
```

## Contract

- `directory` is an existing, trusted **absolute directory path**; reject relative or non-string values with `TypeError`. Do not create the directory.
- `ticket` is a non-array object with a positive **safe integer** `id`, a non-blank string `title` of at most 120 characters, and a `status` of `open`, `in_progress` or `resolved`. Reject invalid values with `TypeError` **before touching the filesystem**.
- Save only `{ id, title, status }` as UTF-8 JSON followed by a newline. Use `${ticket.id}.json` as the final name under `directory`.
- Write into a **unique temporary file in the same directory**, created exclusively using the `wx` flag. Open it with mode `0o600` (subject to operating-system semantics).
- Always close the file handle with `try/finally`. Rename the completed temporary file to the final name. If writing, closing or renaming fails, attempt to remove the temporary file, preserve the original error and reject.
- Return the final absolute filename only when the rename succeeds. Replacing an existing regular file is allowed.
- Use built-in Node.js modules only. Assume the directory is trusted and stable; do not add a file server or an untrusted path API.

You can use `node:crypto`'s `randomUUID()` for a temporary suffix, `node:fs/promises` for `open`, `rename` and `rm`, and `node:path` for `join`. A unique name plus `'wx'` avoids accidentally opening an existing temporary file. Do not silently fall back to writing directly to the destination when rename fails.

## Check your answer

```sh
cd chapters/12-reading-and-writing-files
node check.mjs ./lab-answer.js
```

The checker covers success, replacement, invalid inputs and failure cleanup. Then read [the solution explanation](./solution.md) and [reference implementation](./solution.js).

**Reflect:** Why is a closed file handle important? What can still go wrong if two processes write the same ticket, or if the machine loses power after the rename?

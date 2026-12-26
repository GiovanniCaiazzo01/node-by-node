# Lab — Read a ticket only from its permitted directory

A support-desk CLI lets a user name a ticket file relative to a trusted directory. Write a function that reads the requested JSON but refuses to access an outside file, even through an existing symlink.

Create `lab-answer.js` in this directory and export:

```js
export async function readTicket(rootDirectory, relativeName) {
  // Your implementation goes here.
}
```

## Contract

- `rootDirectory` must be an **absolute path string**, supplied by trusted configuration. Reject other values with `TypeError`.
- `relativeName` must be a non-empty string and must **not** be an absolute path. Reject missing or wrongly typed values with `TypeError` and absolute paths with `Error`.
- Read an existing JSON file only if it resolves **strictly below** the root. An attempt to refer to the root itself, a parent or a sibling is an error. The checker expects the word `escapes` in the error for outside-root paths.
- Permit nested files and symlinks that resolve **inside** the root. Reject symlinks to outside files and directories, with an error containing `escapes`.
- Return the parsed JSON value, not its raw text. Allow `ENOENT` and `SyntaxError` to reach the caller for missing files and invalid JSON.
- Use only Node.js built-ins. Do not use string-prefix comparison as an authorization check, and do not assume the caller's working directory equals this module's directory.

Hint: `path.resolve()` and `path.relative()` can check the candidate as a path string; `fs.promises.realpath()` resolves existing symlinks. Check containment after **both** steps.

This task assumes a trusted, stable directory tree. It is **not** a complete defense against someone who can replace symlinks between checking and reading.

## Run and reflect

```sh
cd chapters/11-paths-and-filesystem-safety
node check.mjs ./lab-answer.js
```

The checker imports your module, creates temporary fixtures and deletes them after the run. Do not point it at code you do not trust. After trying your own answer, compare it with [the explained solution](./solution.md).

**Question:** why are `path.resolve(root, input)` and `candidate.startsWith(root)` insufficient? What does checking `realpath()` fix, and what *doesn't* it fix?

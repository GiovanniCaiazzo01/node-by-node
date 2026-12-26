# 12. Reading and writing files

A support agent changes ticket #42 from `open` to `resolved`. Reading the saved JSON is easy, but saving the new version raises another question: **what happens if a file write fails halfway through?** We want a readable program that reports errors, releases resources and avoids needlessly damaging the last good snapshot.

This chapter compares Node.js's three common file API styles. Then it practices writing a small file through a **file handle** and replacing the saved version only after the new one is complete. It builds on the [callback lesson](../06-callbacks-and-error-first-apis/README.md), [Promise lesson](../07-promises-and-async-await/README.md) and [safe paths lesson](../11-paths-and-filesystem-safety/README.md).

## 12.1 Three ways to read the same file

A **synchronous** operation finishes before the next JavaScript statement runs. `readFileSync` reads the complete file and returns its contents, or throws an error. While it waits for file I/O, the event loop cannot run other JavaScript callbacks. This is sometimes convenient in a small, one-time CLI, but a poor choice inside a busy request handler.

```js
import { readFileSync } from 'node:fs';
const text = readFileSync(new URL('./fixtures/42.json', import.meta.url), 'utf8');
console.log(JSON.parse(text).id); // 42
```

A **callback** version starts the operation and tells a supplied function when it finishes. Its first argument reports an error. Chapter 6 explained how to handle both file and JSON parsing failures:

```js
import { readFile } from 'node:fs';
readFile(new URL('./fixtures/42.json', import.meta.url), 'utf8', (error, text) => {
  if (error) return console.error(error.code);
  try { console.log(JSON.parse(text).id); }
  catch (parseError) { console.error(parseError.message); }
});
```

The **Promise** version reports success or failure through a Promise. Use `await` with `try/catch` when a read may fail:

```js
import { readFile } from 'node:fs/promises';
const text = await readFile(new URL('./fixtures/42.json', import.meta.url), 'utf8');
console.log(JSON.parse(text).id); // 42
```

All three examples read the **whole file into memory**, and all three run `JSON.parse()` on the main thread. Asynchronous I/O only frees the event loop while the file is being read. For large or untrusted inputs we need limits and, later, [streams and backpressure](../15-streams-and-backpressure/README.md).

Run the [complete example](./example.js):

```sh
cd chapters/12-reading-and-writing-files
npm start
```

Expected output:

```text
Sync: #42
Callback: #42
Promise: #42
Saved: resolved
```

It reads a committed fixture three ways, then creates a **disposable temporary directory** for a write demonstration. The original fixture does not change. Since its path is a URL relative to `import.meta.url`, the example can be launched from another working directory.

## 12.2 Writing directly can damage the previous contents

`writeFile(path, contents)` is a convenient whole-file operation. With its default write flag, it creates a missing file or **truncates an existing file** before writing the replacement. Suppose the old ticket was valid, but the new write fails after opening the destination. The old contents might already be gone.

```js
import { writeFile } from 'node:fs/promises';
await writeFile('./42.json', '{"id":42,"status":"resolved"}\n', 'utf8');
```

A rejected Promise tells you something failed. It does **not** tell you the file was left untouched. Cancelling `writeFile` with an `AbortSignal` is also best effort and may leave some bytes written.

Do not write to the same file concurrently without coordinating the updates. [Node.js does not synchronize them for you](https://nodejs.org/api/fs.html#promises-api). `await` only waits for the operation *this caller* started; it does not serialize separate callers.

## 12.3 Own and close a file handle

An open file has a **file descriptor**: a small operating-system identifier for the opened resource. `fs.promises.open()` returns a **FileHandle**, an object that lets us read or write through that descriptor. The program should call `close()` when finished, including when a read or write fails.

```js
import { open } from 'node:fs/promises';

const handle = await open('./42.json', 'r');
try {
  const text = await handle.readFile('utf8');
  console.log(text);
} finally {
  await handle.close();
}
```

The mode `'r'` opens for reading. The `finally` block runs when the read succeeds or throws. If `open()` itself fails, no handle was returned to close. Do not rely on garbage collection to eventually close descriptors; keeping many handles open can exhaust process resources.

When you only need a small, complete file, plain `readFile(path)` manages its own descriptor. Explicit handles matter when you control how a file is opened or perform multiple operations on the same descriptor. We will use them for an exclusive temporary file.

## 12.4 Prepare a new snapshot, then rename it

The [solution](./solution.js) saves a tiny, validated ticket into a trusted directory using these steps:

1. Check the directory and ticket fields **before creating any file**. The ticket ID is a positive safe integer, not an arbitrary filename.
2. Make a random temporary filename **next to** the destination. Open it with `'wx'`, which creates a new file exclusively rather than overwriting a name that already exists.
3. Write the complete JSON and use `try/finally` to close the handle.
4. Rename the temporary file to the intended name. On an error, attempt to delete the temporary file and report the error.

```js
const handle = await open(temporary, 'wx', 0o600);
try {
  await handle.writeFile(contents, 'utf8');
} finally {
  await handle.close();
}
await rename(temporary, target);
```

The [full solution](./solution.js) also handles two failures during one save. If the write and close both fail, it reports the write error and attempts to remove the temporary file. If only close fails, it reports that error and skips the rename.

On POSIX systems, mode `0o600` gives a new file owner-only read and write permissions. Windows does not enforce these permission bits in the same way. The exclusive `'wx'` flag makes accidental temp-name reuse fail rather than silently replace another file.

On a local POSIX filesystem, renaming a completed file over an existing one is atomic: a reader opening that name gets either the old file or the new one, never a half-written mixture. The temporary file must be on the same filesystem, because a rename across devices fails with `EXDEV`. That is why we create it next to the destination.

The pattern has limits:

- Two writers can still overwrite each other. The last rename wins.
- A power loss can still lose the update. Surviving one requires calling `handle.sync()` before the rename and syncing the parent directory after it.
- A process crash can leave an orphaned `.tmp` file.

The code also assumes a **trusted directory** that nobody hostile can alter while it runs. The symlink and time-of-check/time-of-use risks from [chapter 11](../11-paths-and-filesystem-safety/README.md) still apply. A multi-user ticket service would use a database for shared updates.

## 12.5 See the failures

Try changing the example's fixture URL to a missing file. `readFileSync` would throw immediately; the callback would receive an `ENOENT` error; and the Promise would reject. The mechanism for reporting failures differs even though the underlying missing-file problem is the same.

In the lab, a missing destination directory also yields an `ENOENT`. If the target name is already a **directory**, the final rename fails. The reference solution then removes the temporary file and leaves that directory unchanged. The [checker](./check.mjs) creates both situations in temporary test folders.

The same failure can have a different `error.code` on another platform. Preserve the original error so the caller can decide whether to retry, report or stop.

## 12.6 Practice and recap

Implement [the lab](./lab.md) yourself, then compare [the explained solution](./solution.md). The lab asks for input checks, exclusive temporary creation, cleanup, closed handles and a final replacement. Run:

```sh
npm test                        # reference implementation
node check.mjs ./solution.js
node check.mjs ./lab-answer.js  # after writing your solution
```

**Recap:** direct overwrites can destroy the old file before the new one is complete. Write a sibling temporary file, close it, then rename it. Whoever opens a file handle closes it, on every path.

[Previous chapter](../11-paths-and-filesystem-safety/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../13-buffers-bytes-and-text-encoding/README.md)

## Further reading

- [File system API](https://nodejs.org/api/fs.html): every `readFile`/`writeFile` form, `FileHandle`, open flags and the warnings about concurrent modification
- [Don't block the event loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop): why synchronous file calls hurt a server

[Verification record](../../docs/verification/12-reading-and-writing-files.md)

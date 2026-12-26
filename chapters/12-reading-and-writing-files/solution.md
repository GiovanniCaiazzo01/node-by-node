# Explained solution — Write separately, close, then replace

The [reference implementation](./solution.js) uses a **temporary file** next to the final ticket. It prepares the complete JSON before creating any file. This matters: an invalid ticket must not damage an existing snapshot.

First, validate the trusted absolute directory, positive safe integer ID, title and status. The ID becomes a filename; its numeric-only contract prevents a path such as `../other.json` from being supplied as an ID. The saved document is built from three approved fields rather than spreading all caller-supplied properties into the file.

Next, generate a temporary sibling such as `.42.<random>.tmp`. `open(temp, 'wx', 0o600)` asks for a **new, exclusive** file: it fails if the path already exists. The file handle owns an operating-system resource, so the nested `finally` attempts to close it whether `writeFile()` succeeds or fails. If both operations throw, keep the write error. If only close fails, report the close error.

```js
const handle = await open(temporary, 'wx', 0o600);
let writeFailed = false;
try {
  await handle.writeFile(contents, 'utf8');
} catch (error) {
  writeFailed = true;
  throw error;
} finally {
  try {
    await handle.close();
  } catch (error) {
    if (!writeFailed) throw error;
  }
}
await rename(temporary, target);
```

The outer `catch` attempts to delete the temporary file if it was created. Cleanup is **best effort**. The code rethrows the original failure even when removing the temporary file also fails. This preserves the cause of the failed save. A filesystem failure or process crash can still leave a temporary file.

The final `rename` switches the name from the temporary file to the destination on the same filesystem. On a local POSIX filesystem, a reader opening that name sees the old complete file or the new one, not a partial write. There is no lock: if two writers save the same ticket, whichever renames last wins. There is also no `fsync`, so a power loss may still lose the change.

A simpler `await writeFile(target, contents)` is suitable for some disposable files, but it opens the destination for replacement directly. A failure halfway through leaves readers with a damaged file. For large content, use the streams from [chapter 15](../15-streams-and-backpressure/README.md) instead of building the whole string in memory.

Run `npm test` or `node check.mjs ./solution.js`. Try a scratch implementation that calls `writeFile(target, JSON.stringify(ticket))` directly: it may appear to pass the happy path but should fail the checker's invalid-input and rename-failure cases.

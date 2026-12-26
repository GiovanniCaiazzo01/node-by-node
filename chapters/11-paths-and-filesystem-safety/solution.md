# Explained solution — Resolve paths, then examine their actual targets

See [the reference implementation](./solution.js). It separates **input checks**, **lexical containment** and **filesystem containment** so that each has a clear purpose.

First, require an absolute configured root and a non-empty relative filename. This avoids making a sensitive path depend on the caller's current working directory. Reject an absolute filename before combining it with the root; `path.resolve(root, '/outside')` would otherwise ignore the root on POSIX.

Then compare whole path segments:

```js
function strictlyInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative);
}
```

We reject an empty result because the contract allows **files below** the root, not the root directory itself. A path to a sibling such as `tickets-archive` produces `../tickets-archive/...`, even though the sibling starts with the characters `tickets`.

Now check the physical target:

```js
const root = await realpath(rootDirectory);
const candidate = path.resolve(root, relativeName);
if (!strictlyInside(root, candidate)) {
  throw new Error('Path escapes the ticket directory');
}

const target = await realpath(candidate);
if (!strictlyInside(root, target)) {
  throw new Error('Symlink target escapes the ticket directory');
}
return JSON.parse(await readFile(target, 'utf8'));
```

The first containment check catches text such as `../private.json`. The second catches a symlink which appears inside the root but points elsewhere. A symlink whose real target is inside the root is acceptable for this lab. Missing files fail at `realpath()` with `ENOENT`, while malformed JSON fails at `JSON.parse()` with `SyntaxError`.

`realpath()` **does not lock a file or prevent changes after checking it**. Because this solution performs a separate `readFile()`, it has a time-of-check/time-of-use gap. Use it only on a directory that untrusted users cannot write to.

Run the reference:

```sh
npm start
npm test
node check.mjs ./solution.js
```

Try an intentionally broken scratch implementation that reads `path.resolve(rootDirectory, relativeName)` without either containment check. The checker should fail on traversal, absolute paths and escaping symlinks. Do not replace the reference implementation for this experiment.

**Tradeoff:** resolving each path adds filesystem calls. In many APIs, an opaque ticket ID mapped to a trusted filename is better than exposing arbitrary file paths at all. The next chapter covers file I/O and cleanup in more detail.

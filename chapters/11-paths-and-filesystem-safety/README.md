# 11. Paths and filesystem safety

A support-desk tool reads ticket files from a directory. It works when you run it from its own folder, but fails when you launch it from another folder. Then someone supplies `../private.json` as a filename. How can we find our own files reliably without allowing that name to escape the intended directory?

There are two problems to solve: where a relative path starts, and where a path supplied by a user ends up.

## 11.1 The working directory is not the module directory

A **relative path** has no starting location built into it. Node.js resolves it against the **current working directory**, available as `process.cwd()`. This is normally the directory you launched the process from, not the one containing the JavaScript file.

```js
import { readFile } from 'node:fs/promises';

// This only works if the current working directory contains data/tickets/42.json.
const contents = await readFile('./data/tickets/42.json', 'utf8');
```

An **absolute path** includes its starting location. In an ES module, `import.meta.url` identifies the current module as a `file:` URL. Use a URL relative to it when the file ships alongside your code:

```js
const ticketURL = new URL('./data/tickets/42.json', import.meta.url);
const contents = await readFile(ticketURL, 'utf8');
```

The filesystem API accepts a `file:` URL directly. When you need a **path string**, use `fileURLToPath(ticketURL)` from `node:url`. Do not use `ticketURL.pathname` instead: it is percent-encoded, so a space in a directory name becomes `%20`. The reverse conversion is `pathToFileURL(pathString)`.

When you only need this module's location as a path, `import.meta.dirname` and `import.meta.filename` provide it directly. They replace the `__dirname` and `__filename` variables of CommonJS.

Run [the example](./example.js):

```sh
cd chapters/11-paths-and-filesystem-safety
npm start
```

Expected output:

```text
Ticket: #42 (open)
Module-relative path is absolute: true
Path/URL round trip: true
```

The example also works from another working directory when you give Node.js the absolute path to `example.js`. Use module-relative paths for files that ship with the program. The location of user data should come from configuration.

## 11.2 Build paths with `node:path`, not string concatenation

`node:path` works with filesystem **path strings**, not URLs. `path.join()` joins and normalizes segments. `path.resolve()` produces an absolute, normalized result. When its arguments do not include an absolute path, `resolve()` uses the current working directory.

```js
import path from 'node:path';

const root = '/srv/support/tickets';      // illustrative POSIX path
path.resolve(root, '42.json');             // /srv/support/tickets/42.json
path.resolve(root, '../private.json');     // /srv/support/private.json
path.resolve(root, '/etc/hosts');          // /etc/hosts
```

The last two lines show why `path.resolve(root, userInput)` does not keep a user inside `root`: `..` can move to a parent directory, and an absolute user path can replace the root altogether.

Using input like this to reach files outside the permitted area is called **path traversal**. The obvious check, `candidate.startsWith(root)`, is wrong: `/srv/support/tickets-old` starts with `/srv/support/tickets` but is a sibling, not a child.

Instead, ask `path.relative(root, candidate)` for the path **from** the root **to** the candidate. For a permitted child file, the answer might be `42.json` or `nested/17.json`. For an escaped path it might start with `..`, or be absolute on a different volume. For the root directory itself, it is empty. Check whole segments, not just a `..` prefix (a file named `..notes.json` is not traversal).

```js
const relative = path.relative(root, candidate);
const inside = relative !== '' &&
  relative !== '..' &&
  !relative.startsWith(`..${path.sep}`) &&
  !path.isAbsolute(relative);
```

`path.sep` is `/` on Linux and macOS and `\` on Windows, which also has drive letters. The functions in `node:path` follow the rules of the system they run on.

## 11.3 A safe-looking path may still reach outside

The path functions above work on **strings**. They do not consult the filesystem. A **symbolic link** (symlink) is a filesystem entry that points to another file or directory. A path that looks like `tickets/link.json` could actually point to `../private.json`.

For an **existing file**, `fs.promises.realpath()` asks the filesystem to resolve its actual path, including symlinks. Our [reference solution](./solution.js) combines both checks:

1. Accept only an absolute, trusted root-directory path and a non-empty relative filename.
2. Resolve the root with `realpath()`, then resolve the candidate against it as a string. Reject a candidate outside the root.
3. Resolve the existing candidate with `realpath()`; check its location inside the real root again.
4. Read and parse the ticket JSON. Preserve errors such as `ENOENT` (missing file) and `SyntaxError` (invalid JSON).

The second check catches symlinks that currently point outside the root. The reference allows a symlink that resolves to a file **inside** the root.

**One gap remains.** Time passes between checking the path and opening the file. An attacker who can write to the directory could swap a file for a symlink in that moment. This is called a **time-of-check/time-of-use race**. The code above is safe only if untrusted users cannot modify the tree, so set the directory's permissions accordingly.

Often you can avoid user-supplied paths entirely: accept a ticket ID instead of a filename, and build the filename yourself.

## 11.4 Try the lab

Complete [the lab](./lab.md) without opening the solution first. Then compare your reasoning with [the explained solution](./solution.md). The checker creates temporary files and symlinks, then tries both permitted and forbidden reads.

```sh
npm test                     # checks the reference solution
node check.mjs ./solution.js
node check.mjs ./lab-answer.js  # after writing your answer
```

**Recap:** use module-relative URLs for files that ship with your code. When a user supplies part of a path, compare whole path segments with `path.relative()`, then check again after `realpath()` has followed any symlinks.

[Previous chapter](../10-cancellation-and-bounded-concurrency/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../12-reading-and-writing-files/README.md)

## Further reading

- [Path API](https://nodejs.org/api/path.html): `resolve`, `relative`, `sep` and the Windows and POSIX variants
- [File system API](https://nodejs.org/api/fs.html): `realpath()` and which functions accept file URLs
- [`import.meta`](https://nodejs.org/api/esm.html#importmeta): `url`, `filename` and `dirname`
- [OWASP: Path traversal](https://owasp.org/www-community/attacks/Path_Traversal): how the attack looks in practice

[Verification record](../../docs/verification/11-paths-and-filesystem-safety.md)

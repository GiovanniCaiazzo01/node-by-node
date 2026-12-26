# 1. Node.js and the runtime

`document.title` works in a Chrome page and throws in Node.js. `process.version` works in Node.js and throws in a Chrome page. Yet both run the same language on the same engine. Why?

The answer lies in separating three things: the JavaScript language, the engine that executes it, and the runtime that connects it to files, networks and processes. This chapter draws those lines with a small program you can run.

The examples use JavaScript so we can focus on the runtime. If Node.js is not installed yet, read the explanation first, then follow [chapter 2](../02-installing-nodejs-with-nvm/README.md) before running the code.

## 1.1 Language, engine, runtime

Consider this expression:

```js
[10, 20, 30].map(number => number * 2);
```

Arrays, functions, and multiplication are part of JavaScript. This calculation does not need a browser, a network connection, or a file on disk.

To execute that JavaScript, we need an **engine**. Node.js uses [V8](https://v8.dev/), the engine also used by Google Chrome.

An engine alone does not provide everything an application needs. Reading a file, opening a network connection, or inspecting the running process requires capabilities supplied by the surrounding environment.

That environment is the **runtime**. Node.js combines V8 with APIs and supporting components for building programs outside the browser.

```text
Your JavaScript program
        |
Node.js: V8 + runtime APIs + supporting components
        |
Operating system
```

The language describes the computation. The runtime provides capabilities beyond the language.

## 1.2 The same language, different surroundings

A browser page and a Node.js program can use the same JavaScript syntax while having access to different APIs.

In a browser page:

```js
document.title = 'Support desk';
```

`document` represents the page. Node.js has no page, so it does not provide that object. Running this statement in a Node.js script throws a `ReferenceError`.

In Node.js:

```js
console.log(process.version);
```

`process` describes the running Node.js process. It belongs neither to the JavaScript language nor to the browser.

Some APIs exist in both environments. Both provide `console`, and modern Node.js also includes `fetch`. Seeing either one in a program does not tell you that a browser page exists.

| Feature or API | Browser page | Node.js |
| --- | --- | --- |
| Arrays, objects, `map`, `JSON` | Yes | Yes |
| `console` | Yes | Yes |
| `fetch` | Yes | Yes |
| Page `document` | Yes | No built-in page document |
| `process` | Not a standard page API | Yes |
| `node:fs` filesystem module | Not a browser module | Yes |

Libraries can add other objects, but sharing an engine does not make two runtimes identical.

## 1.3 Run a small report

From the repository root:

```sh
node chapters/01-nodejs-and-runtime/example.mjs
```

The `.mjs` extension tells Node.js to treat the file as a JavaScript ES module. We will study modules in chapter 4; no compiler or package installation is needed here.

Here is [example.mjs](./example.mjs):

```js
const numbers = [10, 20, 30];

const report = {
  doubled: numbers.map(number => number * 2),
  runtime: process.release.name,
  nodeVersion: process.version,
  v8Version: process.versions.v8,
  documentType: typeof document,
  fetchType: typeof fetch,
};

console.log(JSON.stringify(report, null, 2));
```

Start with the familiar operations. `map` doubles each number. The object collects the results. `JSON.stringify` turns it into readable JSON.

The remaining values describe the environment:

- `process.release.name` identifies the runtime as `node`.
- `process.version` reports the Node.js version running this file.
- `process.versions.v8` reports the version of the engine embedded in that runtime.
- `typeof document` returns the string `"undefined"` because there is no page document.
- `typeof fetch` returns `"function"` because the runtime provides that API.

`typeof document` does not try to read a property from the missing object. That is why it can report its absence without throwing the error that `document.title` would produce.

Your report should contain `[20, 40, 60]`, the runtime name `node`, and the two type strings above. The version fields depend on your installation. Read them from the process rather than copying them into the program.

Node.js and V8 have different version numbers because they are separately versioned components. Updating Node.js may also update the embedded engine.

## 1.4 What running Node.js does not mean

The example prints its report and exits. It does not start an HTTP server. A server is a program whose code opens a listening socket, and we will write one in [chapter 22](../22-a-native-http-server/README.md).

Running in Node.js does not make every operation asynchronous either. A long calculation delays all other JavaScript in the process. [Chapter 8](../08-the-event-loop-and-timers/README.md) shows why.

## 1.5 Laboratory

Create a runtime report for a small support-desk queue. The [assignment](./lab.md) gives the input and expected fields; the [solution](./solution.md) explains the implementation separately.

## 1.6 Check your work

From the repository root:

```sh
node chapters/01-nodejs-and-runtime/check.mjs
```

This checks the example and reference solution. A successful run ends with:

```text
PASS: example and lab report
```

To check your own report instead of the reference solution:

```sh
node chapters/01-nodejs-and-runtime/check.mjs ./chapters/01-nodejs-and-runtime/my-report.mjs
```

The checker runs both files, reads their JSON output, and compares it with the expected reports. It takes the expected versions from the Node.js executable running it, so any installation can pass. Extra output, missing fields, and incorrect values cause the check to fail.

The checker executes the file you give it, here and in every later chapter. Pass it only code you trust.

If `node` is not found, complete chapter 2. If the JSON cannot be read, check that your script prints one JSON object without extra messages.

Before continuing, explain why Chrome and Node.js can share V8 without sharing `document`.

[Contents](../../CONTENTS.md) · [Next chapter](../02-installing-nodejs-with-nvm/README.md)

## Further reading

- [Introduction to Node.js](https://nodejs.org/en/learn/getting-started/introduction-to-nodejs): what the runtime adds to V8
- [Differences between Node.js and the browser](https://nodejs.org/en/learn/getting-started/differences-between-nodejs-and-the-browser)
- [Node.js globals](https://nodejs.org/api/globals.html): every name available without an import, including `fetch`
- [Process API](https://nodejs.org/api/process.html): `process.version`, `process.versions` and much more
- [V8](https://v8.dev/): the engine

[Verification record](../../docs/verification/01-nodejs-and-runtime.md)

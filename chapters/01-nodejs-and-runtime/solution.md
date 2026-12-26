# Solution — A runtime report for the support desk

The complete implementation is in [solution.mjs](./solution.mjs). From the repository root:

```sh
node chapters/01-nodejs-and-runtime/solution.mjs
node chapters/01-nodejs-and-runtime/check.mjs
```

The second command checks both the lesson example and this solution.

## Start with the queue

```js
const tickets = ['Cannot sign in', 'Invoice missing', 'Change email'];
```

The count comes from `tickets.length`. The transformed titles come from:

```js
tickets.map(title => title.toUpperCase());
```

`map` builds a new array, and `toUpperCase` produces the uppercase form of each title. The original input remains unchanged. These are JavaScript operations; they do not depend on a Node.js-specific API.

## Add information from the runtime

`process.release.name`, `process.version`, and `process.versions.v8` describe the running environment. Reading them at execution time keeps the report accurate when a different Node.js installation runs the file.

`typeof document` returns the string `"undefined"`. That string can be included in JSON. It is different from assigning the value `undefined`, which `JSON.stringify` would omit from an object.

`typeof fetch` returns `"function"`. This tells us the API exists; it does not call it or send a request. Node.js can provide `fetch` without providing a browser document.

## Print the report

```js
console.log(JSON.stringify(report, null, 2));
```

`JSON.stringify` serializes the object. The final argument adds indentation so it is easier to read. `console.log` writes the result to the terminal.

The array operations and JSON serialization belong to JavaScript. The `process` object comes from Node.js. `console` and `fetch` are host APIs also available in browsers.

## Read the check correctly

The checker confirms the output and successful termination. It does not inspect how you calculated each field. That is why changing the input is useful: a computed report adapts, while a copied result stays the same.

The [lesson](./README.md#further-reading) links to the API documentation.

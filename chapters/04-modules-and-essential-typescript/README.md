# 4. Modules and essential TypeScript

Your support-desk script is growing. It formats tickets, decides which need attention, and prints a report. If every operation lives in one file, changing the report can accidentally change how tickets are formatted elsewhere.

A **module** is a file that exposes specific values to other files. It gives a small piece of your program a clear job. In this chapter, you will connect a ticket report from separate modules, recognize common import errors, and then use TypeScript to catch mistakes before the code runs.

## 4.1 One file does not need to do everything

Open [ticket.js](./ticket.js):

```js
export function formatTicket(ticket) {
  return `#${ticket.id} [${ticket.status}] ${ticket.title}`;
}

export function needsAttention(ticket) {
  return ticket.status === 'open';
}
```

These functions do two different jobs: the first produces readable text, and the second answers a yes-or-no question. The `export` keyword makes each function available to other modules.

Now open [example.js](./example.js):

```js
import { formatTicket, needsAttention } from './ticket.js';
import statusNote from './legacy-status.cjs';

const ticket = { id: 17, status: 'open', title: 'Password reset' };

console.log(`${formatTicket(ticket)} — ${statusNote(ticket.status)}`);
console.log(`Needs attention: ${needsAttention(ticket)}`);
```

An `import` tells Node.js which module provides a value. Curly braces request **named exports**: these names must match the ones exported by `ticket.js`. The second import has no braces because it receives a **default export** from a different module format; we will inspect that file shortly.

The first import starts with `./`, meaning “look relative to this file.” A package import looks different: chapter 3 used `import ticketLabel from 'ticket-label'` to request an installed package by name. For local ECMAScript module imports in Node.js, include the filename extension: `./ticket.js`, not `./ticket`.

## 4.2 Why `.js` is a module here

A project can contain JavaScript files in two module formats. **ECMAScript modules (ESM)** use `import` and `export`. **CommonJS** is Node.js's older module format; it commonly uses `require()` and `module.exports`.

The [package.json](./package.json) in this directory says:

```json
{
  "name": "support-desk-modules-practice",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "start": "node example.js",
    "test": "node check.mjs"
  }
}
```

With `"type": "module"`, Node.js treats `.js` files inside this package as ESM, unless another nearer package boundary says otherwise. An `.mjs` file is ESM regardless of that field. A `.cjs` file is CommonJS regardless of that field.

From the repository root, run:

```sh
cd chapters/04-modules-and-essential-typescript
node --version
npm --version
npm start
```

You should see:

```text
#17 [open] Password reset — needs triage
Needs attention: true
```

This package has no dependencies, so there is nothing to install. That is true of every chapter until 39, except the TypeScript project later in this one.

## 4.3 Meet a CommonJS module

Open [legacy-status.cjs](./legacy-status.cjs):

```js
module.exports = function statusNote(status) {
  return status === 'open' ? 'needs triage' : 'already handled';
};
```

This file exports a function through `module.exports`. A CommonJS file may be part of an older package, or simply a file that has not been converted to ESM. You do not have to rewrite it to use it.

When an ESM file imports a CommonJS module, its **default import** receives the `module.exports` value. That is why this works:

```js
import statusNote from './legacy-status.cjs';
```

Node.js sometimes offers named imports from CommonJS files too, but only for exports it can [detect by scanning the source](https://nodejs.org/api/esm.html#commonjs-namespaces). The default import always works.

The other direction works in current Node.js releases as well: `require()` can [load an ES module](https://nodejs.org/api/modules.html#loading-ecmascript-modules-using-require), provided that module and its imports do not use top-level `await`.

## 4.4 Two useful failures

**Failure 1 — leave off the extension.** This import fails:

```js
import { formatTicket } from './ticket';
```

The file on disk is `ticket.js`. Unlike `require()`, an ESM import does not try adding `.js`, so it fails with `ERR_MODULE_NOT_FOUND`. Fix it by writing `./ticket.js`.

**Failure 2 — assume a named CommonJS export.** `legacy-status.cjs` has no named export called `statusNote`:

```js
import { statusNote } from './legacy-status.cjs';
```

The CommonJS file assigns the whole function to `module.exports`, so there is no named export to find and Node.js throws a `SyntaxError`. Use the default import shown earlier.

## 4.5 Practice, check, and look ahead

Complete the [lab](./lab.md): build a report for a resolved ticket using the existing exports. Try before opening the [separate solution](./solution.md).

Run the automated checks:

```sh
npm test
```

The checker exercises the normal report, the reference solution, the exported functions, and both import failures. You should see:

```text
PASS: ESM imports, CommonJS default interop and two deliberate import failures
```

To check your own solution, create `lab-answer.js` in this chapter directory (or a scratch copy) and run:

```sh
node check.mjs ./lab-answer.js
```

The rest of the chapter gives those tickets a type.

## 4.6 TypeScript catches mistakes before running code

Modules help us organize the support-desk report. But JavaScript will still let us create a ticket with an unexpected status or a string where an ID should be a number. TypeScript gives us a way to describe the values our functions expect and to check our source code **before** we run it.

Look at [typescript/src/ticket.ts](./typescript/src/ticket.ts):

```ts
export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export type Ticket = {
  id: number;
  title: string;
  status: TicketStatus;
};
```

A **type** describes an expected shape. `TicketStatus` is a *union*: the status must be one of the three listed string values. The `Ticket` type describes the fields a ticket object should have. TypeScript checks code that uses these types; JavaScript does not gain new runtime rules from them.

Now open [typescript/src/example.ts](./typescript/src/example.ts). It imports the functions it will call and separately imports a type:

```ts
import { formatTicket, needsAttention } from './ticket.js';
import type { Ticket } from './ticket.js';

const ticket: Ticket = { id: 27, status: 'open', title: 'Password reset' };

console.log(formatTicket(ticket));
console.log(`Needs attention: ${needsAttention(ticket)}`);
```

The `import type` declaration helps the type checker and disappears from the emitted JavaScript. The `.js` extension looks wrong in a `.ts` file, but it is correct: TypeScript's Node-aware module mode resolves `./ticket.js` to `ticket.ts` while checking source, then leaves `./ticket.js` in the generated code so Node.js can find the built file. Using `./ticket.ts` would need a different configuration.

## 4.7 Checking and building are separate jobs

**Type checking** asks whether the source follows its declared types. **Building** produces the JavaScript that Node.js will execute.

In [typescript/tsconfig.json](./typescript/tsconfig.json), `strict` enables stronger checks, `module: "NodeNext"` follows Node.js's module rules, `rootDir` selects `src`, and `outDir` places generated files under `dist`. `noEmitOnError` prevents a build with type errors from generating output. Our example has no Node-specific TypeScript imports, so it does not need the `@types/node` package yet.

The small TypeScript practice project has its **own** [package.json](./typescript/package.json) and [lockfile](./typescript/package-lock.json). It pins the compiler to TypeScript 7.1.2, so everyone sees the same compiler errors. This install needs access to the npm registry:

```sh
# From chapters/04-modules-and-essential-typescript
(
  set -e
  cd typescript
  npm ci --ignore-scripts --no-audit --no-fund
  npm run typecheck
  npm run build
  npm start
  npm test
)
```

The expected output from `npm start` is:

```text
#27 [open] Password reset
Needs attention: true
```

`npm run typecheck` uses `tsc --noEmit`: it reports errors but does not write JavaScript. `npm run build` uses `tsc` to create `dist/example.js`, `dist/ticket.js` and the other example files. `npm start` runs the **generated JavaScript**, not the `.ts` source. `dist/` and `node_modules/` are ignored by Git. Keep the `package-lock.json` instead.

## 4.8 A rejected mistake, and a mistake types cannot catch

In [typescript/fixtures/wrong-status.ts](./typescript/fixtures/wrong-status.ts), a ticket uses `status: 'waiting'`. That value is not part of `TicketStatus`. The checker expects the TypeScript compiler to reject it with `TS2322`. A second fixture, [missing-extension.ts](./typescript/fixtures/missing-extension.ts), omits `.js` in an ESM import and should be rejected with `TS2835`. These are **expected failures**, not bugs to fix in the checked-in fixtures.

But a successful type check does not validate incoming data. [typescript/src/unsafe.ts](./typescript/src/unsafe.ts) contains:

```ts
const ticket = JSON.parse('{"id":41,"status":"waiting","title":"Email delivery stalled"}') as Ticket;
```

`as Ticket` is a **type assertion**: it tells the type checker what to assume. Nothing checks the parsed JSON at runtime. The file type-checks, and the built program prints `#41 [waiting] ...`. Types catch programmer mistakes, not malformed data from outside the program. [Chapter 43](../43-runtime-schemas-and-typescript-boundaries/README.md) adds runtime validation.

### Running `.ts` files directly

Node.js can also run many `.ts` files without a build. Since versions 22.18 and 23.6 it does this by default, through **type stripping**: it replaces the type annotations with whitespace and runs what remains. It does not type-check, and it ignores `tsconfig.json`. The invalid fixture shows the difference. From `typescript/`:

```sh
node fixtures/wrong-status.ts
```

This prints `Broken status`, even though `tsc` rejects the same file. You still need `tsc --noEmit` to find type errors.

Type stripping also leaves import paths alone. `node src/example.ts` fails here, because the source imports `./ticket.js` and that file exists only in `dist/`. A project meant to run its source directly would import `./ticket.ts` and enable the matching [compiler options](https://nodejs.org/api/typescript.html#type-stripping). We use the compiled output in this chapter.

### TypeScript practice

From the chapter directory, complete the [TypeScript lab](./typescript/lab.md) in its own scratch copy, then compare the [solution](./typescript/solution.md).

**Recap:** modules connect files, and types describe values during development. `tsc --noEmit` checks, `tsc` builds, and `node dist/example.js` runs. Neither a type assertion nor type stripping validates input.

[Previous chapter](../03-npm-and-reproducible-projects/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../05-processes-and-configuration/README.md)

## Further reading

- [ECMAScript modules in Node.js](https://nodejs.org/api/esm.html): import rules, file extensions and CommonJS interop
- [Packages](https://nodejs.org/api/packages.html): the `"type"` field and package boundaries
- [Node.js TypeScript support](https://nodejs.org/api/typescript.html): what type stripping handles and what it ignores
- [TypeScript everyday types](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html): unions, object types and assertions
- [TypeScript module reference](https://www.typescriptlang.org/docs/handbook/modules/reference): `NodeNext` and file extensions in detail
- [TSConfig options](https://www.typescriptlang.org/tsconfig/)

[Verification record](../../docs/verification/04-modules-and-essential-typescript.md)

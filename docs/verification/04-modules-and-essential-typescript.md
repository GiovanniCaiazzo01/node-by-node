# Verification record: 4. Modules and essential TypeScript

Dated evidence for [the lesson](../../chapters/04-modules-and-essential-typescript/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official documentation checked on **2026-11-09**:

1. [Node.js ESM documentation](https://nodejs.org/api/esm.html) — named exports and imports, mandatory file extensions, CommonJS default interop and limited named-export detection (current docs consulted: Node.js v26.13.0).
2. [Node.js package documentation](https://nodejs.org/api/packages.html) — the `"type"` field and explicit `.mjs`/`.cjs` file format markers.
3. [Node.js TypeScript documentation](https://nodejs.org/api/typescript.html) — built-in type stripping removes annotations but does not type-check source code or follow the full compiler configuration.
4. [TypeScript module reference](https://www.typescriptlang.org/docs/handbook/modules/reference) — NodeNext mode, ESM and CommonJS compiler behavior and file extensions.
5. [TypeScript handbook: everyday types](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html) and [TSConfig options](https://www.typescriptlang.org/tsconfig/) — union types, strict checking, compiler output and `noEmit`.
6. [npm registry metadata for TypeScript 5.8.3](https://registry.npmjs.org/typescript/5.8.3) — exact compiler version, tarball address, integrity hash and binary names.

**Executed locally on 2026-11-09:** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`. Generated the zero-dependency `package-lock.json` with `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund`; ran `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm test` and `node check.mjs ./solution.js`; all passed. The checker confirmed that a local ESM import without `.js` fails and that an unsupported CommonJS named import fails. No TypeScript build, macOS test, other Node.js version check, package registry request, or load benchmark was performed for this increment.

**TypeScript increment verified on 2026-11-09:** Linux x86_64, Node.js `v22.16.0`, npm `10.9.2`, and a **globally available TypeScript `5.8.3` compiler**. In `typescript/`, `npm run typecheck`, `npm run build`, `npm start`, and `TSC_BIN=$(command -v tsc) npm test` succeeded. The checker rebuilt from a clean `dist/`, verified the example and separate solution output, checked that type-only imports were erased, and reproduced `TS2322` for a bad ticket status and `TS2835` for an ESM import without an extension. The intentionally unsafe JSON assertion compiled and printed the invalid `waiting` status, demonstrating the runtime boundary. `node --experimental-strip-types fixtures/wrong-status.ts` also ran on Node.js v22.16.0 despite the TypeScript type error (with an ExperimentalWarning). `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund` succeeded with the checked-in registry metadata. The registry tarball hash was compared with the official npm metadata. A scratch-copy lab built and printed the expected result, rejected an invalid status with `TS2322`, then type-checked successfully again after the correction. **A fresh `npm ci` could not complete:** offline installation returned `ENOTCACHED`, and a registry request failed due DNS/network restrictions. Therefore the clean download/install path, macOS, and other Node/TypeScript versions remain unverified. No registry audit, HTTP test, or benchmark was run.

The earlier installation gap was verified on 2026-11-28 from a clean Linux x86_64 copy. With Node.js 26.13.1 and npm 11.20.0, `npm ci --ignore-scripts --no-audit --no-fund` succeeded from an empty cache in `typescript/`. The installed TypeScript 5.8.3 passed `npm run typecheck`, `npm run build`, `npm start` and `npm test`, including the deliberate compiler errors.

# 3. npm and reproducible projects

Imagine two developers opening the same support-desk project. One can run it; the other gets “Cannot find package.” They both have Node.js. What is missing?

A Node.js installation runs code. A **project** also needs a record of the code it depends on, commands for working with it, and a repeatable way to install those dependencies. The tool called **npm** helps with all three.

By the end of this chapter you will be able to read a `package.json`, run its scripts, explain why `package-lock.json` belongs in version control, and choose between `npm install` and `npm ci`.

## 3.1 A project has a manifest

Open [package.json](./package.json). A **manifest** is a file describing a project. For npm, its name is `package.json`.

```json
{
  "name": "support-desk-npm-practice",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "start": "node example.mjs",
    "test": "node check.mjs",
    "inspect": "ticket-inspect"
  },
  "dependencies": {
    "ticket-label": "file:./packages/ticket-label"
  },
  "devDependencies": {
    "ticket-inspect": "file:./packages/ticket-inspect"
  }
}
```

`name` and `version` identify this practice project. `private: true` prevents an accidental `npm publish` of the root project. The `type` field influences how Node.js interprets `.js` files; chapter 4 explains modules. The examples here use `.mjs`, which Node.js treats as ES modules.

Two sections matter immediately:

- **`scripts`** names commands the project provides. `npm start` runs the `start` script. `npm test` runs `test`; other names use `npm run <name>`.
- **Dependencies** are packages the project needs. A *package* is reusable code with its own manifest. npm can obtain packages from a registry (a package repository) or from a local path.

We use two tiny local packages in `packages/` so this exercise runs without contacting a registry. Most real dependencies come from one.

## 3.2 Install, then run

You need Node.js and npm from [chapter 2](../02-installing-nodejs-with-nvm/README.md). From the repository root:

```sh
cd chapters/03-npm-and-reproducible-projects
node --version
npm --version
npm ci --offline --ignore-scripts --no-audit --no-fund
npm start
npm run inspect
```

`npm ci` installs the dependencies described by the checked-in lockfile. In this example `--offline` is possible because both packages are local. `--ignore-scripts` skips dependency install hooks; our fixtures do not need any. `--no-audit` avoids contacting the registry for the audit report, and `--no-fund` suppresses funding messages. A project with registry dependencies would normally run plain `npm ci`, with network access.

The two commands should print these lines (npm also prints script headers):

```text
#17 [open] Password reset
Ticket inspector: development command available
```

Here, [example.mjs](./example.mjs) asks the installed `ticket-label` package to format one ticket. The package lives in [packages/ticket-label](./packages/ticket-label/package.json). The `inspect` command comes from a small executable supplied by [packages/ticket-inspect](./packages/ticket-inspect/package.json). When npm runs a script, it makes installed package commands available through `node_modules/.bin`.

Installing the dependencies is what makes `import ticketLabel from 'ticket-label'` work. Chapter 4 covers imports.

## 3.3 Dependencies have different jobs

`dependencies` contains code required for the program to do its usual work. Our example needs `ticket-label` whenever it prints a ticket.

`devDependencies` contains development-time tools. Our `ticket-inspect` command helps during development, but the ticket formatter does not need it to run.

Try this after the first successful installation:

```sh
npm ci --omit=dev --offline --ignore-scripts --no-audit --no-fund
npm start
```

The ticket still prints. The development executable is no longer installed. `npm run inspect` now fails with a “not found” error. Restore both scopes with:

```sh
npm ci --offline --ignore-scripts --no-audit --no-fund
```

The choice of scope is about **when a package is required**, not how important it is. Tests and build tools matter, but the running program does not need them.

When adding a registry package in a future project, commands such as `npm install some-package` or `npm install --save-dev some-tool` usually update both your manifest and your lockfile.

## 3.4 Why there are two project files

`package.json` expresses **what the project requests**. For registry packages it can use a version *range*: `^1.2.3`, for example, normally permits versions from `1.2.3` up to but not including `2.0.0`. The caret has stricter boundaries for `0.x` releases. A version range is not the same as one exact version.

[package-lock.json](./package-lock.json) records **the dependency tree npm resolved**. A *lockfile* is that saved resolution, including indirect dependencies when present. Without it, later installs can choose newer packages that still fit the ranges. Review and commit the manifest and lockfile together.

Our lockfile has `lockfileVersion: 3` and entries for both local packages. These entries point at relative directories; they do not include the registry tarball integrity fields you may see in a normal registry-based lockfile. A lockfile is not a copy of the installed code, so the local source directories must travel with the project too.

`node_modules/` is where npm puts or links installed packages. It is generated locally, so we ignore it with [.gitignore](./.gitignore). Keep `package-lock.json` in Git; leave `node_modules/` out.

## 3.5 `npm install` versus `npm ci`

Both commands install packages, but they treat the lockfile differently:

| Command | Intended use | What it does if the manifest and lock disagree |
| --- | --- | --- |
| `npm install` | Add or intentionally update dependencies during development | Resolves as needed and can update the lockfile |
| `npm ci` | Start from the recorded tree in a clean environment | Fails instead of repairing the lockfile |

`npm ci` requires an existing lockfile, clears an existing `node_modules/` first, and does not rewrite the manifest or lockfile. That makes it useful for a fresh checkout and automated checks. The result can still vary with the operating system, CPU architecture and Node.js version, for example when a package ships native code.

A simple failure demonstrates the difference. In a scratch copy of this chapter, add this extra entry to `dependencies` without running `npm install`:

```json
"unlocked-ticket-label": "file:./packages/ticket-label"
```

Keep the existing `ticket-label` entry. Now `npm ci --offline --ignore-scripts --no-audit --no-fund` should reject the manifest because the extra dependency is missing from the lockfile. To fix an intentional dependency change, run `npm install` so npm updates the lockfile, review the diff, and commit both files. Do not hand-edit the lockfile. To undo the experiment, restore your original manifest instead.

## 3.6 Practice and verify

The [lab](./lab.md) asks you to create a second ticket report, add an npm script, and explain the broken-lockfile case. Its [solution](./solution.md) is separate.

Once the dependencies are installed, run:

```sh
npm test
```

Or run the checker without installing anything in the chapter first:

```sh
node check.mjs
```

It builds a temporary project, performs an offline clean install, checks the example and reference solution, omits the development dependencies, and confirms that a stale lockfile is rejected. The final line is:

```text
PASS: npm scripts, dependency scopes, clean install and lockfile rejection
```

To test your own answer, save it as `lab-answer.mjs` in this directory and run `node check.mjs ./lab-answer.mjs`.

If an install fails, check that you are inside this chapter directory, both `packages/` fixtures are present, and Node.js/npm are available. An `npm ci` error about an out-of-sync manifest means the dependency requests and the lockfile disagree; do not delete the lockfile to silence it.

A lockfile makes installs repeatable. It says nothing about whether the installed code is trustworthy or free of vulnerabilities. [Chapter 55](../55-security-review-and-ci-gates/README.md) introduces `npm audit` and its limits.

[Previous chapter](../02-installing-nodejs-with-nvm/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../04-modules-and-essential-typescript/README.md)

## Further reading

- [package.json](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/): every manifest field
- [package-lock.json](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/): what the lockfile records and why it is committed
- [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/) and [npm install](https://docs.npmjs.com/cli/v11/commands/npm-install/): full behavior and options
- [npm run](https://docs.npmjs.com/cli/v11/commands/npm-run/): how scripts find installed commands
- [Semver caret ranges](https://github.com/npm/node-semver#caret-ranges-123-025-004): the exact rules, including `0.x`

[Verification record](../../docs/verification/03-npm-and-reproducible-projects.md)

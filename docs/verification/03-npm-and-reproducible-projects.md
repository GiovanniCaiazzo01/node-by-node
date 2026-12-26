# Verification record: 3. npm and reproducible projects

Dated evidence for [the lesson](../../chapters/03-npm-and-reproducible-projects/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official npm documentation reviewed on **2026-11-09**:

1. [package.json](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/): manifest fields, dependency scopes, local paths and version requests.
2. [npm run](https://docs.npmjs.com/cli/v11/commands/npm-run/): script names and locally installed command lookup.
3. [package-lock.json](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/): dependency tree, lockfile format and source control.
4. [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/): clean install, lockfile mismatch and omit behavior.
5. [npm install](https://docs.npmjs.com/cli/v11/commands/npm-install/): updating dependency requests and the lockfile.
6. [Semver ranges](https://github.com/npm/node-semver#caret-ranges-123-025-004): caret range behavior.

**Executed in a temporary Linux x86_64 environment on 2026-11-09:** Node.js **v22.16.0**, npm **10.9.2**. `npm install --offline --ignore-scripts --no-audit --no-fund` generated the committed lockfile for these local packages; `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm start`, `npm run inspect`, and `npm test` passed. The test verified a positive clean install, runtime code with `--omit=dev`, absence of the development executable, and an intentional manifest/lock mismatch that failed as expected. The test runs local package fixtures only and makes no registry requests. npm 11 behavior was checked against docs, **not** executed; macOS and other Node/npm versions were **not** execution-tested. No package registry audit or production security assessment was performed.

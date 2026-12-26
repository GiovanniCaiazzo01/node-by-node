# Laboratory — A runtime report for the support desk

A support-desk tool needs to describe its queue and the environment running it. Build a small report that keeps these two kinds of information together.

## Your task

Create `my-report.mjs` in this chapter's directory. Start with these titles:

```js
const tickets = ['Cannot sign in', 'Invoice missing', 'Change email'];
```

Print one JSON object with the following fields:

| Field | Value |
| --- | --- |
| `service` | `support-desk` |
| `ticketCount` | The array length |
| `titles` | A new array of uppercase titles, in the original order |
| `runtime` | `process.release.name` |
| `nodeVersion` | `process.version` |
| `v8Version` | `process.versions.v8` |
| `documentType` | `typeof document` |
| `fetchType` | `typeof fetch` |

Calculate the count and transformed titles from the input. Read the runtime information when the program runs. Use `JSON.stringify` to print the report; you do not need any packages.

## Run and check

From the repository root:

```sh
node chapters/01-nodejs-and-runtime/my-report.mjs
node chapters/01-nodejs-and-runtime/check.mjs ./chapters/01-nodejs-and-runtime/my-report.mjs
```

A successful check ends with:

```text
PASS: example and lab report
```

The count should be `3`, and the titles should be `CANNOT SIGN IN`, `INVOICE MISSING`, and `CHANGE EMAIL`. The type fields should contain the strings `"undefined"` and `"function"`. Read the versions from the running process instead of typing them in.

Print only the JSON report. Extra headings or debug messages prevent the checker from reading it.

## Change the input

Temporarily add `'Update address'` to the array and run your report directly. The count should become `4`, and the new title should be `UPDATE ADDRESS`.

Restore the original input before running the supplied check again. This small change helps you see whether the report is computed from the data rather than written as a fixed result.

## Explain the result

In `my-answers.md`, briefly explain which parts of your report use JavaScript language features and which read information from Node.js. Include why finding a `fetch` function does not mean a browser page exists.

Your work is complete when the check passes, the changed input produces the expected result, and you can explain that distinction.

Compare your work with the separate [solution](./solution.md).

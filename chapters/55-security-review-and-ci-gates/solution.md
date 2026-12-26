# Explained solution — Refuse the write and prove nothing changed

An owner-scoped repository should read, edit and delete only rows that belong to the verified account. It is not sufficient for the handler to return `not_found` if it has already changed another person's data.

A small independent test can use the Chapter 51 function and the Chapter 54 fixture. Add it to `security.test.mjs` in the scratch copy so the gate runs it. The file already imports `test`, `assert` and `makeDesk`. Extend its service import to include `editTicket`.

```js
test('Bob cannot edit Alice\'s ticket', async () => {
  const { repo, bob } = makeDesk();
  const before = repo.snapshot();
  assert.equal((await editTicket(repo, bob, 10,
    { title: 'Unauthorized change' })).kind, 'not_found');
  assert.deepEqual(repo.snapshot(), before);
});
```

The first assertion checks the caller's result. The second checks the persistent state represented by the fixture. Together they say more than either one alone. Creating the fixture inside the test stops a previous test's mutation from contaminating this check.

`unsafe-unscoped.mjs` removes an ownership restriction on **reads**. The failure `cross-owner read must be denied` is evidence that the reference review notices this specific regression. A broken write needs its own test, like the one above.

These are in-memory calls to the service. Before a real release, also test sessions, HTTP responses and the actual SQL. The [capstone release gate](./README.md#run-the-capstone-release-gate) does that.

In a project with dependencies and a committed `package-lock.json`, run `npm ci` in a clean environment, then inspect `npm audit --audit-level=high` output and exit status with a functioning registry. A reported advisory needs review, and an unreachable registry means the audit did not happen.

Finally, do a manual diff review for credentials, accidental `console.log` of private data, untrusted owner/role fields and risky scripts. If a secret leaked, rotate it rather than assuming that a new commit erased every old copy. These checks complement the tests; they do not replace them.

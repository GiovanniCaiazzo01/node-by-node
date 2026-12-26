# Lab — Make the first incident decision safer

A Support Desk release has raised the ticket error rate. Your colleague immediately suggests rolling back the application, even though the database schema was changed. At the same time, a queue dashboard shows pending jobs. Which risk should be checked before making either change?

Start with [`starter.mjs`](./starter.mjs) and implement `planIncident(snapshot)`. It is a pure decision function: it receives a snapshot and returns advice. A record contains exactly six required boolean signals: `crossOwnerAccess`, `ticketErrorSpike`, `queueBacklog`, `databaseReachable`, `previousAppCompatible`, `outboxIntact`. Reject a missing object, an array, missing fields or a non-boolean field with `TypeError`.

Return an object with `priority`, `action` and a nonempty explanatory `reason`. Apply the safety order **ownership exposure → database outage → uncertain outbox → release regression → queue backlog → observation**. Use the following action names: `isolate-affected-route`, `investigate-database`, `stop-and-reconcile`, `hold-release-and-escalate` (release regression and incompatible previous app), `consider-app-rollback` (regression and compatible previous app), `inspect-consumers-and-retry`, `continue-monitoring`. Priorities are `security`, `data`, `availability`, `delivery` and `observe` as appropriate.

The priority is the **first question to investigate**, not permission to run a shell command. The checker will verify both overlapping alarms and malformed input. In particular, do **not** erase queue work or recommend an application rollback before verifying schema compatibility.

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
# Edit answer.mjs, then:
node check.mjs ./answer.mjs
node --test runbook.test.mjs
```

The checker takes one answer file. Exit `1` means the candidate failed, and exit `2` means the invocation or answer file needs attention.

Success means handling all 64 combinations of the six signals and rejecting malformed records. The checker freezes valid snapshots to catch accidental edits and accepts any reason that is nonempty after trimming. The independent [solution](./solution.md) is available after you try.

## Safety extension — Which commands can change state?

Do not run these commands as part of this exercise. Read the [operator checklist](./OPERATIONS.md) and classify each: `kubectl rollout history`, `pg_dump -Fc -f backup.dump testdb`, `pg_restore --list backup.dump`, `createdb restored_test`, and `pg_restore -d restored_test backup.dump`.

For each, identify whether it changes the source database, a local file, or the destination database. Then answer: why must you verify the target cluster and the archive's trust before a restore? Does `--single-transaction` undo `createdb` or validate application authorization? What extra checks would establish that the isolated restored database is actually usable?

The answers are in [solution.md](./solution.md).

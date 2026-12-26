# Explained solution — Order risks before remediation

The reference function in [`solution.mjs`](./solution.mjs) begins by checking the input. If a telemetry field is missing, `undefined` should not silently be treated as `false`: that could make an unobserved database outage look healthy. The function therefore rejects every missing or non-boolean signal.

Next it returns as soon as it identifies the **highest-priority known problem**. An ownership leak outranks a routine availability regression because a successful HTTP response can still be a privacy violation. A database outage comes before a code rollback: if the database cannot answer, changing API versions is an untested guess. An uncertain outbox state requires reconciliation before new retry attempts could produce duplicate effects.

Only after these checks does the function consider an application rollback. `previousAppCompatible` must be true even to **consider** it. That does not authorize a production rollback: an operator still needs the release revision, tested compatibility, current traffic and an approved recovery plan. A growing queue is not a reason to delete jobs; retained work may be exactly what ensures delivery after recovery.

The final `continue-monitoring` branch means merely that none of the **six constructed alarms** is present. It does not prove that the deployed service is healthy. A real incident has missing signals, changing data, uncertain side effects and human escalation responsibilities.

```sh
node check.mjs ./solution.mjs
node check.mjs ./starter.mjs
```

The first should pass. The second fails at the first snapshot with exposed ticket data, because the starter never looks at that signal. It also ignores the schema and would clear a waiting queue. The [operating runbook](./OPERATIONS.md) lists the evidence behind each signal.

## Safety extension — Separate inspection from changes

`kubectl rollout history` reads rollout history without changing the Deployment. `pg_dump -Fc -f backup.dump testdb` reads `testdb`, but creates or overwrites the **local archive file**, which can contain private data; the source database is not restored or replaced. `pg_restore --list backup.dump` reads the archive and lists its contents without connecting to a destination for restoration.

`createdb restored_test` is a database **write**: it creates a new database on the selected PostgreSQL cluster. `pg_restore -d restored_test backup.dump` is also a **write**: it reconstructs objects and rows in the named destination. Do not classify either as read-only merely because the destination is intended to be disposable.

Check the exact host, port, account and database identity, make sure the destination is isolated, and inspect/trust the source archive first. `--single-transaction` can roll back SQL executed by the restore if it fails; it cannot undo the earlier `createdb`, authenticate the archive or prove that ownership restrictions and permissions survived. The runbook uses `--no-owner --no-acl` for a simpler test restore, so production privileges need a separate check. To know that the restored database is usable, start the app against it and check expected tickets, constraints and an owner denial.

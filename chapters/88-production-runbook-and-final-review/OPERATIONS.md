# Support Desk operating runbook

Use this as a template. It describes the Support Desk from the [capstone](../../capstone/README.md): a Fastify API, an outbox relay and a BullMQ worker, with PostgreSQL and Redis. Names such as `YOUR_NAMESPACE` depend on your environment, so fill them in before you need them. Rehearse each procedure on a disposable copy first.

## Before a rollout

Write down:

- the new and previous revision or image digest;
- the current schema version and outbox event format;
- the operator, a second person and the change window;
- the size of the first step and the signal that stops the rollout;
- the exact rollback command.

Confirm that the previous application can read the **current** schema and events. If it cannot, a rollback is not an option, and you need another plan before you start.

Run the capstone's [release gate](../55-security-review-and-ci-gates/README.md#run-the-capstone-release-gate) or your own equivalent. It should cover the refusals as well as the successes: another user's ticket returns 404, a stale status change returns 409, and an event survives a queue outage.

Then start the new replica, wait for readiness, send it a small share of traffic and drain an old one. Watch errors, p95 latency, pool waits and the oldest outbox event before you widen the rollout. Stop on any data exposure, any uncertainty about stored data, or an unexplained rise in errors.

## During an incident

1. **Declare it and name one owner.** Record the start time, the release and what users see. Keep tokens and ticket contents out of the notes.
2. **Confirm the signal from a second source.** Compare the alert with logs, traces, or database and queue records.
3. **Contain the highest risk.** Close a leaking route, or stop sending traffic to a bad release. Do not delete rows or jobs.
4. **Change one thing, then check.** Repeat the failing journey and its refusal case. Note the command and the result.
5. **Write the timeline and the follow-ups.** Schedule a rehearsal for every step that was unclear.

## Symptoms and first steps

| Symptom | Look at | First step | Avoid |
| --- | --- | --- | --- |
| Another user's ticket is visible | Request ID, SQL owner condition | Close the route, preserve logs, escalate | Waiting because most requests succeed |
| New version returns more 5xx | Errors by route and revision, readiness | Stop the rollout, check compatibility | Rolling back blindly after a migration |
| PostgreSQL is unreachable | Connection errors, database health | Restore access, then check which writes committed | Repeating writes that are not idempotent |
| Oldest outbox event keeps aging | Relay logs, Redis health, `attempts` | Repair the relay or Redis; the backlog then drains | Deleting events or clearing the queue |
| Latency rises, errors do not | Pool waits, event-loop delay, CPU | Find the wait, then limit new work if needed | Adding replicas that share the same pool limit |
| Requests fail during deploys | Drain duration, deadline, exit code | Compare the termination grace period with the drain | Shortening the deadline |

In the capstone, the relay stops retrying an event after six attempts. Such an event stays in the outbox with no publication time until someone reviews it, so look for it after a long Redis outage.

## Inspect before you change

Check the target environment and account before any command, even a read-only one.

### Kubernetes

These commands only read:

```sh
kubectl -n YOUR_NAMESPACE rollout status deployment/YOUR_DEPLOYMENT
kubectl -n YOUR_NAMESPACE rollout history deployment/YOUR_DEPLOYMENT
kubectl -n YOUR_NAMESPACE get pods -l app=YOUR_APP
```

`kubectl rollout undo` **changes** the running application. It does not touch PostgreSQL and cannot reverse a migration.

### PostgreSQL backups

`pg_dump` reads the database and writes an archive file. That file contains private data, so restrict access to it and keep it out of Git. `pg_restore --list` prints the archive's contents without connecting to a database.

```sh
pg_dump -Fc -f support_desk_test.dump support_desk_test
pg_restore --list support_desk_test.dump
```

The next two commands **write**. Run them against an isolated server and a database name that does not exist yet:

```sh
createdb support_desk_restore_test
pg_restore --single-transaction --no-owner --no-acl \
  -d support_desk_restore_test support_desk_test.dump
```

- `PGHOST`, `PGPORT`, `PGUSER` or a saved service can silently select another server. Check them first.
- `--single-transaction` undoes a failed restore, but not the earlier `createdb`.
- `--no-owner` and `--no-acl` skip ownership and grants, so test production roles separately.
- Restore only archives you trust. An archive can run code chosen by the source's superusers.
- `--clean` drops existing objects. Do not add it out of habit.

A restore that exits with 0 is only half done. Start the application against the restored database and check a ticket, a denied request and a login. The [capstone restore rehearsal](../../capstone/RESTORE.md) does this step by step, including [which notifications to replay](../../capstone/RESTORE.md#decide-which-notifications-to-replay).

A dump captures one database at one moment. To lose less than the time since the last dump, plan for continuous archiving and point-in-time recovery.

## Alerts

| Signal | Why it matters | Decide for your service |
| --- | --- | --- |
| Failed ticket requests, p95 and p99 latency | Users feel it directly | Window, threshold and who is paged |
| Replicas not ready, requests cut off at shutdown | Capacity is shrinking | Minimum ready replicas |
| Pool waits, failed transactions | The database is the bottleneck | Connection budget across all processes |
| Age of the oldest unpublished event, failed jobs | Notifications are late | Acceptable delay |
| Sudden change in 401, 403 or 404 rates | A regression or an attack | Who investigates |
| CPU throttling, memory, event-loop delay | The process is close to a limit | Limits from your container settings |

Ticket requests can stay fast while the outbox grows, so watch both paths. The [load exercise](../../capstone/LOAD.md) shows this with real numbers.

## Final evidence map

What you can check on your own machine, and what only a real environment can show:

| Question | Where to check it |
| --- | --- |
| Are owners and administrators separated? | [Recovery drill](../../capstone/README.md#run-the-recovery-drill) |
| Do notifications survive crashes and a queue outage? | [Recovery drill](../../capstone/README.md#run-the-recovery-drill) |
| Can the data be restored and used? | [Restore rehearsal](../../capstone/RESTORE.md) |
| How do HTTP and notifications behave under a burst? | [Load exercise](../../capstone/LOAD.md) |
| Do the containers start, stop and stay private? | [Container deployment](../../capstone/DEPLOY.md) |
| Does overload return a quick 503? | Not built yet: [your final exercise](./README.md#886-run-the-finished-support-desk) |
| Do traffic cutover, TLS, secrets, alerts and production roles work? | Only in your target environment |

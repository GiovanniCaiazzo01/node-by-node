# 88. Production runbook and final review

A new Support Desk release returns more errors than the old one. The queue is growing, and an on-call engineer wants to restart everything. **How do you decide what to protect first, what to measure, and which changes are safe?**

A *runbook* answers those questions before the bad night. It is a short list of observations, decisions and recovery steps for one particular system. In this last chapter you practice the decisions, read a [runbook for the Support Desk](./OPERATIONS.md), and then try it on the [finished application](../../capstone/README.md).

## 88.1 Know what can fail separately

[Chapter 86](../86-design-the-final-support-desk/README.md) drew the system: an API, a relay and a worker, with PostgreSQL and Redis between them. Each part fails in its own way:

| What stops | What users notice | What stays safe |
| --- | --- | --- |
| One API replica | Little, if another replica is ready | Tickets and sessions in PostgreSQL |
| PostgreSQL | Ticket requests fail | Committed data, once the database returns |
| Redis or the relay | Late notifications | Notification intents in the outbox |
| The worker | Late notifications | Queued jobs in Redis |

One reboot does not fix all four. If only the worker is down, restarting the API interrupts healthy users and repairs nothing.

## 88.2 Before release, gather evidence

A release raises three separate questions:

1. **Correctness:** Can Alice read only her own tickets? Does a stale status change fail? Does a replayed event produce one notification? A green health check answers none of these.
2. **Recoverability:** Can the *previous* application version still read the current schema and events? Does a restored backup work? Rolling back code does not reverse a database migration or recall a sent email.
3. **Capacity:** Under a defined workload, do errors, latency, pool waits and queue age stay acceptable? [Chapter 87](../87-make-and-measure-an-improvement/README.md) showed how to compare two versions.

Decide the rollout size, the stop conditions and who may call a rollback **before** the first production request. [Chapter 83](../83-rolling-deploys-shutdown-and-health/README.md) covers the mechanics of replacing one replica.

## 88.3 One alert, one initial question

A useful alert names a risk to users and points to the next measurement:

- **More errors:** which routes, and which dependency?
- **Higher p95 latency:** is the time spent waiting for a pool, a queue, the CPU or an upstream service?
- **A growing age of the oldest outbox event:** is the relay running, and can it reach Redis?

Prefer the *age* of the oldest event to the number of events. A thousand new jobs may be a normal burst. One job that has waited an hour is a problem.

Take thresholds from your service's own measurements, and give every alert an owner and an action. The runbook has a [starting list of signals](./OPERATIONS.md#alerts).

## 88.4 Contain, diagnose, recover, verify

During an incident, protect user data before response times. If Bob can read Alice's ticket, close that route, even if 99% of requests return HTTP 200. If the database is unreachable, look at the database before you ship another release. If you cannot tell whether an event was delivered, find out before you send it again. Never empty a queue to make a dashboard look healthy.

The order of these questions matters more than speed:

```mermaid
flowchart TD
    A{"Ticket data exposed?"} -->|yes| A1["Isolate the route"]
    A -->|no| B{"Database reachable?"}
    B -->|no| B1["Investigate the database"]
    B -->|yes| C{"Outbox state certain?"}
    C -->|no| C1["Stop and reconcile"]
    C -->|yes| D{"Errors after a release?"}
    D -->|yes| D1["Roll back only if the old version fits the schema"]
    D -->|no| E["Check the queue, then keep monitoring"]
```

Afterwards, repeat the user journey that failed and its refusal case. A deployment command that returned zero does not end an incident; a working ticket request does.

## 88.5 Practice the decision

[`example.mjs`](./example.mjs) feeds invented incident snapshots into [`planIncident`](./solution.mjs), which returns a priority, a first action and a reason:

```sh
cd chapters/88-production-runbook-and-final-review
node example.mjs
```

The [starter](./starter.mjs) makes two dangerous choices. It suggests a rollback before it checks for exposed data or an incompatible schema, and it clears a queue because the queue is long. Repair it in the [lab](./lab.md), then read the [explained solution](./solution.md).

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs  # expected PASS, exit 0
node check.mjs ./starter.mjs   # expected FAIL, exit 1
node check.mjs                 # expected usage error, exit 2
```

The function assumes that its six inputs are true. In a real incident, most of the work is finding out whether they are.

## 88.6 Run the finished Support Desk

The [capstone](../../capstone/README.md) is the application this book has been building. It reuses the sessions from Chapter 49, the ticket and administrator routes from Chapters 51 and 52, the outbox pattern from Chapter 62 and the request logs from Chapter 71. Work through it in this order. You need Docker Compose.

1. **[Break it and watch it recover](../../capstone/README.md#run-the-recovery-drill).** The drill stops Redis, crashes the relay and the worker, and ends with one delivery receipt.
2. **[Use it yourself](../../capstone/README.md#explore-the-running-app).** Create a ticket, resolve it as an administrator and follow the notification through PostgreSQL and Redis.
3. **[Measure it](../../capstone/LOAD.md).** Compare two relay strategies under the same load.
4. **[Lose the database and restore it](../../capstone/RESTORE.md).** Decide which notifications to replay when the queue is gone.
5. **[Deploy it in containers](../../capstone/DEPLOY.md).** Run the API, relay and worker as separate services.

Then make it yours. Chapter 86 left one promise open: the capstone has no admission limit. Work on a copy or a branch, add the [gate from Chapter 84](../84-overload-protection-and-fault-injection/gate.mjs) to the ticket routes, and prove three things with a test:

- When every slot is taken, a new ticket request gets 503 without touching the database.
- `/live` still answers.
- Every slot is free again after successful requests, failed requests and clients that disconnect.

There is no solution file for this one. You have the plan from Chapter 86, the measurement method from Chapter 87 and a running system to test against. That is the job.

## Recap

Protect identity and durable data first. Treat deployment, rollback, database recovery and queue replay as separate operations. Prefer a small, reversible change with a clear stop condition. Revise the runbook after every rehearsal and incident.

You started with a script that printed a report. You finish with a service that checks who is asking, survives a crash between its database and its queue, logs how long each request took and can be rebuilt from a backup. More importantly, you know how to find out where it breaks.

[Previous chapter](../87-make-and-measure-an-improvement/README.md) · [Contents](../../CONTENTS.md) · [Run the capstone](../../capstone/README.md)

## Further reading

- [Google SRE Workbook: Incident Response](https://sre.google/workbook/incident-response/): roles, communication and worked examples.
- [PostgreSQL backup and restore](https://www.postgresql.org/docs/18/backup.html): dumps, continuous archiving and point-in-time recovery.
- [Kubernetes `rollout undo`](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_rollout/kubectl_rollout_undo/): what a deployment rollback changes.

[Verification record](../../docs/verification/88-production-runbook-and-final-review.md)

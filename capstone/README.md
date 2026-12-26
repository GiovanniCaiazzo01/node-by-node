# Support Desk capstone

Create a ticket, change its status, and follow the resulting notification through PostgreSQL, BullMQ and a separate worker. The HTTP app stays available when the queue is down because it records the ticket change and notification intent in one PostgreSQL transaction.

This checkpoint combines the [account and session lessons](../chapters/49-login-sessions-and-tokens/README.md), the [owner and administrator routes](../chapters/54-integration-and-negative-case-tests/README.md), and the [outbox lesson](../chapters/62-the-dual-write-problem-and-outbox/README.md). Run it after the [recovery lab](../chapters/66-failure-recovery-integration-lab/README.md).

After the recovery drill, [restore a database backup](./RESTORE.md) into a fresh PostgreSQL volume and recover missing notifications on a fresh Redis queue.

Use the [load exercise](./LOAD.md) to measure HTTP requests and notification delivery separately and compare two relay pacing strategies.

Run `npm run verify:release` from `capstone/` to replay the offline security checks, audit the locked dependencies and run the HTTP and recovery checks on a fresh temporary stack. See the [Chapter 55 release gate](../chapters/55-security-review-and-ci-gates/README.md#run-the-capstone-release-gate).

Follow the [local container deployment](./DEPLOY.md) to run the same application as three services and expose only its API on the host.

## Run the recovery drill

Use Node.js 22 or newer, npm and Docker Compose. Run from the repository root. The project uses loopback ports 55486 and 16386. Start with a fresh disposable stack because the drill registers accounts and stops and restarts its Redis service.

The automated drills send HTTP requests directly to the local API, including when Node.js has an environment proxy configured. The npm install and audit still use your registry and proxy settings.

```sh
cd capstone
export CAPSTONE_DB_PASSWORD='choose-a-disposable-password'
export CAPSTONE_COMPOSE_PROJECT=node-by-node-capstone-drill
npm ci &&
  docker compose -p "$CAPSTONE_COMPOSE_PROJECT" up -d --wait postgres redis &&
  npm test
```

Inspect the outcome while the stack is still running:

```sh
docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T postgres \
  psql -X -U desk_capstone -d support_desk_capstone \
  -c 'SELECT ticket_id, status, attempts, published_at FROM support_desk.outbox;' \
  -c 'SELECT ticket_id, status, attempts FROM support_desk.delivery_receipts;'
```

Look for one published event, one unpublished event that exhausted its retry budget, and one sender receipt with two delivery attempts. The checker observes each boundary in order:

1. Alice creates and edits a ticket. The edit advances its last-modified timestamp. Bob's attempted edits are denied and leave the outbox empty.
2. A constraint rejects the outbox insert. PostgreSQL rolls back the status update too.
3. With Redis stopped, the status change and intent commit. An unsuccessful relay attempt leaves the intent pending. The API restarts and can still read the ticket using Alice's stored session.
4. Redis accepts the job and the relay exits before it marks the event published. Two replacement relays compete after the lease expires. One claims the row and republishes the same event ID. Redis still has one job.
5. A worker records a receipt and exits before it acknowledges the job. BullMQ reports a stalled job. A replacement completes it using the same event ID, leaving one durable receipt across both attempts.
6. A job with an extra private field fails before it reaches the sender. A second outage leaves another event unpublished after six attempts. Alice's logout invalidates her session.

When you finish inspecting this disposable drill, remove its containers and data volumes:

```sh
docker compose -p "$CAPSTONE_COMPOSE_PROJECT" down -v
```

## Explore the running app

For manual use, finish inspecting and remove the recovery stack first. Open a terminal in `capstone/` and start a separate disposable project. The database and Redis need the same loopback ports as the recovery drill.

```sh
export CAPSTONE_DB_PASSWORD='choose-a-disposable-password'
export CAPSTONE_COMPOSE_PROJECT=node-by-node-capstone-manual
npm ci &&
  docker compose -p "$CAPSTONE_COMPOSE_PROJECT" up -d --wait postgres redis
```

Keep that terminal for HTTP requests and cleanup. Open three more terminals in `capstone/`. In each, set the same database password and choose the host-run services:

```sh
export CAPSTONE_DB_PASSWORD='choose-a-disposable-password'
export CAPSTONE_TARGET=source
```

Run one command in each terminal:

| Terminal | Command | Startup output |
| --- | --- | --- |
| API | `npm start` | `Support Desk listening at http://127.0.0.1:3086` |
| Relay | `npm run relay` | `Outbox relay started` |
| Worker | `npm run worker` | `Notice worker ready` |

From the first terminal, check that `GET http://127.0.0.1:3086/ready` returns 200. You can use `curl -i http://127.0.0.1:3086/ready`.

### Create and inspect a ticket

In the first terminal, use curl to register two training accounts. The first account owns the ticket. The second will manage its status.

```sh
desk_url=http://127.0.0.1:3086
owner_account='{"email":"owner@example.test","password":"disposable practice password"}'
admin_account='{"email":"admin@example.test","password":"disposable practice password"}'
desk_json() {
  curl -fsS -H 'Content-Type: application/json' "$@"
}
json_field() {
  node -e '
    const body = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    const value = body[process.argv[1]];
    if (typeof value !== "string" && typeof value !== "number") {
      throw new Error("Missing response field: " + process.argv[1]);
    }
    console.log(value);
  ' "$1"
}

desk_json --data "$owner_account" "$desk_url/users/register" &&
  desk_json --data "$admin_account" "$desk_url/users/register"
```

New accounts start with the `user` role. In the disposable database, give only the training admin account the `admin` role. Expect `UPDATE 1`.

```sh
docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T postgres \
  psql -X -v ON_ERROR_STOP=1 -U desk_capstone -d support_desk_capstone \
  -c "UPDATE support_desk.accounts SET role = 'admin' WHERE email = 'admin@example.test';"
```

Sign in as both accounts, then create and read a ticket as its owner. Keep the tokens and ticket ID in this terminal.

```sh
owner_token=$(desk_json --data "$owner_account" "$desk_url/auth/login" | json_field token) &&
  admin_token=$(desk_json --data "$admin_account" "$desk_url/auth/login" | json_field token) &&
  ticket_id=$(desk_json -H "Authorization: Bearer $owner_token" \
    --data '{"title":"Cannot sign in","description":"Synthetic capstone ticket"}' \
    "$desk_url/tickets" | json_field id) &&
  curl -fsS -H "Authorization: Bearer $owner_token" "$desk_url/tickets/$ticket_id"
```

The response should show that ticket in `open` status.

### Pause and restart delivery

For this manual recovery exercise, stop the relay with Ctrl+C in its own terminal before advancing the ticket. If you came from the [restore rehearsal](./RESTORE.md#follow-the-restore-by-hand), keep the relay running and the worker stopped.

```sh
desk_json -X PATCH -H "Authorization: Bearer $admin_token" \
  --data '{"expectedStatus":"open","status":"in_progress"}' \
  "$desk_url/admin/tickets/$ticket_id/status"
```

The response should show `in_progress`. Run the [outbox and receipt queries](#run-the-recovery-drill) from the first terminal. With the relay paused, the event's `published_at` is empty and there is no receipt. Restart the relay with `npm run relay` and rerun the queries until the event has a publication time and a receipt. For the restore rehearsal, wait for the publication time and keep the tokens for use after the restore.

For manual recovery, end both sessions while the API is still running.

```sh
curl -fsS -X POST -H "Authorization: Bearer $owner_token" "$desk_url/auth/logout" &&
  curl -fsS -X POST -H "Authorization: Bearer $admin_token" "$desk_url/auth/logout"
```

Stop the API, relay and worker with Ctrl+C in their own terminals. Then remove the manual stack from the first terminal.

```sh
docker compose -p "$CAPSTONE_COMPOSE_PROJECT" down -v
```

## Why the recovery works

[db.mjs](./db.mjs) uses one checked-out PostgreSQL connection to change the ticket and insert the outbox event. A conditional update protects against stale changes. Redis stays outside that transaction.

[notices.mjs](./notices.mjs) claims one due row at a time. A lease is permission for one relay to publish the row until a deadline. The claim token prevents a relay from marking a row after another relay has taken over. A failed publish leaves the intent available with an increasing wait between attempts. After six attempts, an unpublished row stays available for investigation instead of cycling automatically. Inspect it before deciding to retry.

BullMQ retains the job under its event ID, and the sender receipt has the same ID as a primary key. Those two checks protect two different operations. One limits duplicate jobs while the queue retains them. The other limits duplicate simulated deliveries even if the job runs again. The fixture retains jobs and receipts so learners can inspect them. A real service needs retention and reconciliation policies, and an external sender needs an idempotency guarantee for effects outside PostgreSQL.

Compose enables Redis AOF persistence. This drill covers queue downtime and process recovery. The separate restore rehearsal starts with an empty Redis volume and shows how to review and replay a published event that has no receipt.

See the [recorded run](../docs/LOCAL-VERIFICATION.md#verified-persistent-outbox-and-process-recovery) for verified versions and observed rows.

## References

[PostgreSQL transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html), [PostgreSQL row locking](https://www.postgresql.org/docs/18/sql-select.html#SQL-FOR-UPDATE-SHARE), [node-postgres transactions](https://node-postgres.com/features/transactions), [BullMQ job IDs](https://docs.bullmq.io/guide/jobs/job-ids), and [BullMQ stalled jobs](https://docs.bullmq.io/guide/jobs/stalled).

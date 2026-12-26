# Rehearse backup and restore

Restore the Support Desk database into a new PostgreSQL volume and see which notifications still need work when the original queue is gone. The exercise uses synthetic tickets in one Compose project. Source and destination each have their own PostgreSQL and Redis services and volumes.

## Run the automatic rehearsal

From `capstone/`, use Node.js, npm and Docker Compose. Finish cleaning up any earlier drill so loopback ports 55486, 55487, 16386 and 16387 are free. Use an unused project name.

```sh
export CAPSTONE_DB_PASSWORD='choose-a-disposable-password'
export CAPSTONE_COMPOSE_PROJECT=node-by-node-capstone-restore-drill
npm ci --ignore-scripts &&
  docker compose --profile restore -p "$CAPSTONE_COMPOSE_PROJECT" up -d --wait &&
  npm run test:restore
```

After inspecting the result, remove the disposable project and volumes.

```sh
docker compose --profile restore -p "$CAPSTONE_COMPOSE_PROJECT" down -v
```

The checker creates three committed notification intents at different stages. One already has a delivery receipt. A second was published to the source queue and has no receipt. The third is waiting for the relay. It takes a PostgreSQL dump, writes another ticket to the source, and restores the archive into a separate empty database. The new ticket must be absent at the destination. The checker verifies stored sessions, owner denial, the restored identity sequence and the last-modified trigger with real HTTP requests and SQL.

A truncated archive must fail and leave the destination schema absent. After a successful restore, the original receipt is preserved. The relay and worker deliver the pending intent and the reviewed published event on the destination queue. Three events then have three receipts. The source queue and outbox keep their earlier state.

## Follow the restore by hand

Remove the automatic rehearsal project before starting the manual exercise. From `capstone/`, choose a fresh project and start its source services:

```sh
export CAPSTONE_DB_PASSWORD='choose-a-disposable-password'
export CAPSTONE_COMPOSE_PROJECT=node-by-node-capstone-restore-manual
npm ci --ignore-scripts &&
  docker compose -p "$CAPSTONE_COMPOSE_PROJECT" up -d --wait postgres redis
```

Start `CAPSTONE_TARGET=source npm start` and `CAPSTONE_TARGET=source npm run relay` in separate terminals in `capstone/`, with the same `CAPSTONE_DB_PASSWORD` in each. Leave the worker stopped so the published notification has no receipt. Use the [account and ticket commands](./README.md#create-and-inspect-a-ticket) against this API. Then [advance the ticket](./README.md#pause-and-restart-delivery) with the admin token while the relay is still running. Use the [outbox inspection query](./README.md#run-the-recovery-drill) and wait until `published_at` shows a timestamp. Stop the source API and relay, and keep the test tokens for the destination check. `restore-postgres` starts with an empty application database.

```sh
archive_dir=$(mktemp -d) &&
  archive="$archive_dir/support-desk.dump" &&
  (
    umask 077
    docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T postgres \
      pg_dump -U desk_capstone -d support_desk_capstone --format=custom > "$archive"
  ) &&
  docker compose --profile restore -p "$CAPSTONE_COMPOSE_PROJECT" up -d --wait restore-postgres restore-redis &&
  docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T restore-postgres \
    pg_restore --list < "$archive"
```

Continue after the archive list succeeds. Restore only a trusted archive. The next block requires a running destination with no `support_desk` schema before it opens the binary stream.

```sh
if destination_empty=$(docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T restore-postgres \
  psql -XAt -v ON_ERROR_STOP=1 -U desk_capstone -d support_desk_capstone \
  -c "SELECT to_regnamespace('support_desk') IS NULL;") &&
  [ "$destination_empty" = t ]; then
  docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T restore-postgres \
    pg_restore -U desk_capstone -d support_desk_capstone \
    --single-transaction --no-owner --no-acl < "$archive"
else
  printf '%s\n' 'Restore stopped. Use a running restore-postgres service with no support_desk schema.' >&2
  false
fi
```

In another terminal in `capstone/`, export the same `CAPSTONE_DB_PASSWORD` and start the destination API:

```sh
CAPSTONE_TARGET=restore npm start
```

In the original terminal, check readiness and try the saved ticket with both tokens.

```sh
curl -fsS "$desk_url/ready" &&
  curl -fsS -H "Authorization: Bearer $owner_token" "$desk_url/tickets/$ticket_id" &&
  curl -sS -o /dev/null -w 'Admin response: %{http_code}\n' \
    -H "Authorization: Bearer $admin_token" "$desk_url/tickets/$ticket_id"
```

The owner should see the ticket in `in_progress` status from the snapshot. The administrator should receive 404 on this owner route. Keep the archive private because it contains password hashes and session digests. Keep using the original terminal for the remaining Compose commands so your project and archive variables are still set.

## Decide which notifications to replay

Keep the relay and worker stopped while inspecting the destination queue and SQL rows. These steps assume the destination Redis instance is freshly initialized. A populated queue could already contain a job whose database entry is under review.

```sh
docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T restore-redis redis-cli DBSIZE
docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T restore-postgres \
  psql -X -U desk_capstone -d support_desk_capstone -c '
    SELECT o.event_id, o.ticket_id, o.published_at, o.attempts,
           r.delivered_at IS NOT NULL AS has_receipt
    FROM support_desk.outbox AS o
    LEFT JOIN support_desk.delivery_receipts AS r USING (event_id)
    ORDER BY o.created_at;'
```

The fresh queue should return `0` keys. Leave rows with receipts alone. The relay can already see unpublished rows within their retry budget. An event that was published to the missing queue and has no receipt needs review. For the exercise, the receipt is the entire delivery effect.

Copy the exact `event_id` of the reviewed row. Keep the destination relay and worker stopped. The block checks that destination Redis is still empty immediately before resetting that row.

```sh
event_id='paste-the-event-id-here'
if ! queue_keys=$(docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T restore-redis redis-cli --raw DBSIZE) ||
  [ "$queue_keys" != 0 ]; then
  printf '%s\n' 'Replay stopped. Check that the destination Redis is running and empty.' >&2
  false
elif ! replayed_event=$(docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T restore-postgres \
  psql -XAtq -v ON_ERROR_STOP=1 -v replay_event="$event_id" \
  -U desk_capstone -d support_desk_capstone < replay-unreceived.sql); then
  printf '%s\n' 'Replay stopped. PostgreSQL could not reset the event.' >&2
  false
elif [ -z "$replayed_event" ]; then
  printf '%s\n' 'Replay stopped. No published event without a receipt matched that ID.' >&2
  false
else
  printf 'Reset event %s for replay.\n' "$replayed_event"
fi
```

Continue after the command reports that it reset your event ID. If the block exits 1, review the reported error and the event's current state before starting the delivery processes.

Export `CAPSTONE_DB_PASSWORD` in two terminals, then run `CAPSTONE_TARGET=restore npm run relay` in one and `CAPSTONE_TARGET=restore npm run worker` in the other. In the original terminal, check for a receipt for the event you selected.

```sh
docker compose -p "$CAPSTONE_COMPOSE_PROJECT" exec -T restore-postgres \
  psql -XAt -v ON_ERROR_STOP=1 -v replay_event="$event_id" \
  -U desk_capstone -d support_desk_capstone -f - <<'SQL'
SELECT event_id, attempts FROM support_desk.delivery_receipts
WHERE event_id = :'replay_event';
SQL
```

If the query is empty, give the worker time to finish and run it again. Expect one row with your event ID and `1` attempt. Stop the API, relay and worker before removing the exercise project, its four disposable volumes and your private archive.

```sh
docker compose --profile restore -p "$CAPSTONE_COMPOSE_PROJECT" down -v &&
  rm -- "$archive" &&
  rmdir -- "$archive_dir"
```

If Compose cleanup fails, keep the archive private and retry cleanup before deleting it.

The PostgreSQL dump captures one database at one point. An external sender might have performed an effect absent from that snapshot. Before replaying external work, reconcile against provider evidence or a durable idempotency key. Production roles, point-in-time recovery and traffic cutover require separate rehearsals. Dump and restore timings printed by this exercise cover the small local archive commands.

See the [recorded rehearsal](../docs/LOCAL-VERIFICATION.md#verified-capstone-backup-and-restore) and the [PostgreSQL archive and restore documentation](https://www.postgresql.org/docs/18/app-pgrestore.html).

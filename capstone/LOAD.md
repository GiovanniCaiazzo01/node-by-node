# Measure the ticket and notification paths

A burst of ticket updates can finish at the API while notifications are still waiting. This exercise measures both paths and changes one thing in the relay. The earlier relay waited 250 ms after every attempt. The default now continues immediately after a successful publication and waits 250 ms when idle or after an error. It still publishes a single event at a time. The database lease, retry budget and worker are the same in both runs.

## Run the comparison

Use Node.js 22 or newer and Docker Compose. From `capstone/`, start a fresh disposable project on loopback ports 55486 and 16386. Leave the API, relay and worker stopped. The runner starts them on its own and refuses a populated database or queue.

```sh
export CAPSTONE_DB_PASSWORD='choose-a-disposable-password'
export CAPSTONE_COMPOSE_PROJECT=node-by-node-capstone-load
npm ci --ignore-scripts &&
  docker compose -p "$CAPSTONE_COMPOSE_PROJECT" up -d --wait postgres redis &&
  npm run measure
```

The four windows run in the order `per-event`, `idle-only`, `idle-only`, `per-event`. Each one warms up separately, then offers 24 authenticated owner reads and 24 admin status changes. Eight clients take the next operation as soon as they finish the previous one. That is a closed-loop burst, so the client count stays fixed while the arrival rate can vary. All four windows use the same four-connection API pool. The previous relay behavior is available as `CAPSTONE_RELAY_PACE=per-event npm run relay` for a local comparison.

## Read the results

The runner prints one JSON object per window. The measurements answer different questions.

| Fields | What to look at |
| --- | --- |
| `http`, `getP95Ms`, `patchP95Ms` | Requests per second for the burst, errors, and client latency through complete response-body validation. A wrong `200` counts as a failure. |
| `api` | CPU time, event-loop utilization, sampled event-loop delay and RSS for the API process. `peakPoolWaiting` is the largest observed checkout queue while all pool clients were in use. A short window can produce few timer samples. Delay readings include the monitor's 10 ms sampling interval, so an idle loop reads about 10 ms, not zero. |
| `notices` | Time from the start of the HTTP burst until BullMQ and PostgreSQL agree all its jobs finished, and p95 from durable intent creation to the SQL delivery receipt. The unpublished count and oldest age are sampled after the HTTP burst while waiting for that agreement. |

Each window also verifies that a stale status change still returns 409 and that each event has one receipt with one attempt. The runner stops with an error if a response contract fails or a notification does not finish. A smaller notification p95 alongside similar HTTP behavior points to the relay. The experiment measures the local host, a short burst and a SQL-backed delivery effect. Use longer windows and the limits of the deployment environment to set service objectives.

After inspecting the results, remove the exercise containers and volumes to free the ports for the [restore rehearsal](./RESTORE.md).

```sh
docker compose -p "$CAPSTONE_COMPOSE_PROJECT" down -v
```

See the [recorded measurements](../docs/LOCAL-VERIFICATION.md#verified-capstone-workload-and-relay-pacing), [Node.js performance hooks](https://nodejs.org/api/perf_hooks.html), [node-postgres pool properties](https://node-postgres.com/apis/pool#properties) and [BullMQ job getters](https://docs.bullmq.io/guide/jobs/getters).

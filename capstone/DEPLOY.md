# Run the Support Desk in containers

Use this local deployment to see the API, relay and worker start from one shared image and run as separate services. PostgreSQL and Redis are reachable inside the Compose network. The host reaches only the API at `http://127.0.0.1:3086`.

## Start a disposable deployment

From `capstone/`, use Docker with BuildKit and a recent Compose plugin that supports `!reset`. Choose an unused project name and leave port 3086 free. The image build uses the capstone lockfile and needs npm registry access. Host Node.js is needed only for the optional checker. Run the deployment commands from this directory in the same terminal.

```sh
export CAPSTONE_DB_PASSWORD='choose-a-disposable-password'
export CAPSTONE_COMPOSE_PROJECT=node-by-node-capstone-deploy-drill
capstone_deploy() {
  docker compose -f compose.yaml -f compose.deploy.yaml -p "$CAPSTONE_COMPOSE_PROJECT" "$@"
}
capstone_deploy up -d --build --wait
```

The [deployment override](./compose.deploy.yaml) removes the host PostgreSQL and Redis ports used by the development drills. The [Dockerfile](./Dockerfile) installs dependencies once for all three processes and starts Node.js as an unprivileged user. The Compose configuration mounts the app filesystem read-only. The build context includes the application and the lesson modules it imports.

## Verify the deployment

For a quick check, use `curl --fail http://127.0.0.1:3086/ready`. To exercise the full disposable stack, keep it running and use Node.js 22 or newer on the host.

```sh
COMPOSE_PATH_SEPARATOR=: COMPOSE_FILE=compose.yaml:compose.deploy.yaml node deploy.check.mjs
```

The checker passes both files and their separator to its Compose child commands. Setting both values on this line keeps them scoped to the checker, so later drills in the same terminal can use their own Compose configuration. [Compose file selection](https://docs.docker.com/compose/how-tos/environment-variables/envvars/#compose_file).

The checker requires fresh volumes because it registers test accounts and stops Redis. It verifies that only the API has a host port, all three app roles use a non-root account, and an administrator cannot read another user's ticket through the owner route. With Redis stopped, the ticket status change still succeeds and its outbox event stays in PostgreSQL. When Redis returns, the worker records one receipt. The checker stops and starts the API and uses the stored session to read the same ticket again.

To match a response to a log entry, run `curl -si http://127.0.0.1:3086/ready` while the stack is running. Copy the response's `x-request-id` value and search for that value under `reqId` in `capstone_deploy logs api`. The `http.response` entry records the route template, status and elapsed time. A request that reaches an application handler and fails can also have an `http.handler_failed` entry under the same ID. See the [Chapter 71 logging example](../chapters/71-structured-logs-and-request-correlation/README.md#714-fastify-already-supplies-a-pino-request-logger).

Inspect the process logs or the stored receipt before removing the disposable deployment.

```sh
capstone_deploy logs api relay worker
capstone_deploy exec -T postgres \
  psql -X -U desk_capstone -d support_desk_capstone \
  -c 'SELECT ticket_id, status, attempts FROM support_desk.delivery_receipts;'
capstone_deploy down -v --rmi local
```

This deployment is bound to the local machine. External routing, TLS, a rollout and secret management require the target environment. See the [executed rehearsal](../docs/LOCAL-VERIFICATION.md#verified-capstone-local-container-deployment) and the Docker documentation for [build contexts](https://docs.docker.com/build/concepts/context/), [Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/) and [Compose overrides](https://docs.docker.com/reference/compose-file/merge/).

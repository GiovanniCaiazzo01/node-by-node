# 29. PostgreSQL in a disposable local environment

Your HTTP server can return a ticket, but where does that ticket live after the Node.js process stops? An array in memory does not survive a restart. Before designing the real support-desk tables, we need a database we can start, inspect and reset without touching a shared service.

In this chapter we start PostgreSQL using **Docker Compose**. A **container** is an isolated process environment created from an image. A **volume** is storage managed separately from that container. Deleting a container and deleting its data are two different operations, and this chapter shows both.

## 29.1 One service, one database

Open [compose.yaml](./compose.yaml). Compose reads this file and starts the `db` service. The image `postgres:18` supplies PostgreSQL and its `psql` command-line client. We name the major version rather than `latest` because a new major version cannot open the old version's data files.

The file creates a user (`desk_local`) and a database (`support_desk`). The password comes from `DESK_PG_PASSWORD` on your machine. Container port `5432` is published as `127.0.0.1:55432`, so only programs on your own computer can reach it. You do not need `psql` on the host: we run it inside the container.

The volume `pg_data` is mounted at `/var/lib/postgresql`. Many older guides mount `/var/lib/postgresql/data`. Do not copy that path here: from version 18, the official image keeps its data in a version-specific directory under the parent.

`POSTGRES_USER` creates a database **superuser**. That is convenient for an exercise and wrong for a deployed application. Choose a throwaway password, not one you use elsewhere. Compose copies it into the container's configuration, where `docker inspect` can show it.

## 29.2 Start and speak SQL

You need Docker with the `docker compose` command, and a network connection for the first image download. The commands below use a POSIX shell (sh, bash or zsh). In fish, use `set -x DESK_PG_PASSWORD 'your-local-value'` instead of `export`.

```sh
cd chapters/29-postgresql-in-a-disposable-local-environment
export DESK_PG_PASSWORD='choose-a-throwaway-local-password'
docker compose config --quiet
docker compose up -d --wait --wait-timeout 90
docker compose ps
```

`config --quiet` validates the file without printing the password. `up --wait` starts the service and waits until its healthcheck succeeds. If it fails, look at `docker compose ps` and `docker compose logs db`.

Two shell variables can trip you up:

- `DESK_PG_PASSWORD` must be set for every `docker compose` command here, even `down`. In a new terminal, export the same value again.
- `COMPOSE_PROJECT_NAME` and `COMPOSE_FILE` must be unset. They would point these commands at a different project from the one the Node.js checkers use.

**Why does the healthcheck use `-h 127.0.0.1`?** On a fresh volume, the official image first starts a temporary PostgreSQL server to initialize the database. That server listens only on a Unix-domain socket, not on TCP. A `pg_isready` check without `-h` could succeed against the temporary server, and `up --wait` would return too early. Checking over TCP avoids that. `pg_isready` still tells you only that the server accepts connections, not that your password or tables are correct.

Now run some SQL:

```sh
docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk -c 'SELECT current_database(), current_user;'
docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f /book/sql/01_setup.sql
docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f /book/sql/02_read.sql
```

| Option | Meaning |
| --- | --- |
| `-T` | Compose: do not allocate a terminal, which suits scripts |
| `-X` | psql: ignore any personal startup file |
| `-v ON_ERROR_STOP=1` | psql: stop at the first SQL error |
| `-U`, `-d` | psql: the database user and the database |
| `-c`, `-f` | psql: run one command, or a file |

The first query prints `support_desk` and `desk_local`. The next two commands create a small marker table and read back row `1`, whose note is `The volume keeps this row`. A **table** stores rows with defined columns. Chapters 30 and 31 explain how to design one.

The setup file uses `CREATE TABLE IF NOT EXISTS` and `ON CONFLICT ... DO NOTHING`, so running it again neither fails nor replaces row `1`.

## 29.3 Which connection checks the password?

Without `-h`, `psql` inside the container connects over a local Unix-domain socket. The official image trusts those connections, so the queries above succeed **without any password check**.

A client in another container connects over TCP, and there the password matters. With `db` running, try the [authentication check](./check-auth.mjs):

```sh
node check-auth.mjs
```

It starts a temporary client container and connects to `db` three times: with the correct password, a wrong one, and the correct one again. The wrong password must be rejected. The third attempt shows that the rejection was not just a server outage.

The client container comes from the `client` service in the Compose file. Its `tools` profile keeps it out of a normal `docker compose up`.

**Changing `DESK_PG_PASSWORD` later does not change the database password.** The image reads `POSTGRES_PASSWORD` only when it initializes an empty data directory. If this check fails on a volume you have used before, you probably started with a different password.

## 29.4 Learn from a failed query

Run the intentional bad query:

```sh
docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f /book/sql/03_expected_error.sql
```

It asks for a column that does not exist, so it should fail. With `ON_ERROR_STOP=1`, `psql` stops and exits with code `3`. Without that setting, `psql` prints the error, carries on with the rest of the file and exits with `0`. An automated script would then report success.

The failed query changed nothing. Run `02_read.sql` again to confirm it.

## 29.5 A container is not its volume

`docker compose down` removes the container and its network but keeps the named volume. Start again and read the row:

```sh
docker compose down
docker compose up -d --wait --wait-timeout 90
docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U desk_local -d support_desk -f /book/sql/02_read.sql
```

```mermaid
flowchart LR
  C1["db container 1"] -- "docker compose down" --> G["container removed"]
  G -- "docker compose up" --> C2["db container 2"]
  C1 --> V[("volume pg_data")]
  C2 --> V
  V -- "down --volumes" --> X["data deleted"]
```

In contrast, `docker compose down --volumes` **deletes the volume and all its data**. Use it only when you want a fresh training database. A volume is not a backup either: it lives on the same disk as everything else.

After completing the lab, you can automate the same proof with [verify-recreation.mjs](./verify-recreation.mjs):

```sh
node verify-recreation.mjs
```

It checks the rows and the password, replaces the `db` container with `docker compose up --force-recreate`, and checks again. It also compares container IDs, so it cannot pass by querying the original container. It needs both markers in place, including the one you add in the lab.

## 29.6 Practice, check, and explain

The [lab](./lab.md) asks you to add marker `2` in a copy of [starter.sql](./starter.sql), make the file safe to rerun, and prove that the row survives replacing the container. Try it before reading the [explained solution](./solution.md) and [solution.sql](./solution.sql).

### Checks that need a running PostgreSQL server

```sh
node check.mjs ./starter.sql       # expected failure: no INSERT
node check.mjs ./unsafe-update.sql # expected failure: overwrites a row
node check.mjs ./solution.sql      # expected success
node check.mjs ./solution.sql      # expected success again
node check-auth.mjs                # expected success
node verify-recreation.mjs         # expected success: new container, same rows
node check.mjs --persisted         # expected success: only reads the rows
```

Read the message when a check fails. A stopped database also makes the starter fail, but for the wrong reason.

The [SQL checker](./check.mjs) deletes and rewrites marker `2`, so use it only on this training database. It hides raw database output because that could contain your password. To see the full error, run the `psql` command from section 29.2 on your file, using the path `/book/lab/your-file.sql`.

### Checks you can run without Docker

```sh
node --test checkers-cli.test.mjs checker-behavior.test.mjs candidate-preflight.test.mjs healthcheck.test.mjs verify-recreation.test.mjs
```

These test the checker scripts themselves, using a fake `docker` command. They say nothing about PostgreSQL.

**Recap:** a container can be replaced while its volume keeps the rows. A passing healthcheck, a successful query and a checked password are three different facts. `down` keeps your data and `down --volumes` deletes it.

[Previous chapter](../28-testing-the-native-server/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../30-relational-models-and-schemas/README.md)

## Further reading

- [Official PostgreSQL image](https://github.com/docker-library/docs/blob/master/postgres/README.md): environment variables, authentication and the version 18 data path.
- [PostgreSQL 18: psql](https://www.postgresql.org/docs/18/app-psql.html): options, `ON_ERROR_STOP` and exit codes.
- [PostgreSQL 18: pg_isready](https://www.postgresql.org/docs/18/app-pg-isready.html): what readiness means.
- [Docker Compose: up](https://docs.docker.com/reference/cli/docker/compose/up/) and [down](https://docs.docker.com/reference/cli/docker/compose/down/): which options replace containers or delete volumes.
- [Docker Compose: profiles](https://docs.docker.com/compose/how-tos/profiles/): services that start only on request.

[Verification record](../../docs/verification/29-postgresql-in-a-disposable-local-environment.md)

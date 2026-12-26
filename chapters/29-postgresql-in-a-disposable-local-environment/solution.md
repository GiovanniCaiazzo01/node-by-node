# Explained solution — A marker that survives recreation

The answer is [solution.sql](./solution.sql):

```sql
INSERT INTO lab_marker (id, note)
VALUES (2, 'My lab row survives')
ON CONFLICT (id) DO NOTHING;
```

## Safe to run twice

`id` is the table's **primary key**, so two rows cannot share a value. A plain `INSERT` would work once and then fail with a duplicate-key error. `ON CONFLICT (id) DO NOTHING` skips the insert when the row already exists.

[unsafe-update.sql](./unsafe-update.sql) uses `DO UPDATE` instead. It can also be rerun without an error, but it replaces whatever note was there. On an empty table the two files behave the same. That is why the checker first stores a different note in row `2`:

```sh
node check.mjs ./unsafe-update.sql  # should fail: changes the existing note
node check.mjs ./solution.sql       # should pass
```

It then deletes row `2` before testing the insert. Without that step, the unfinished starter could pass because an earlier run had already added the row.

## The password check

`docker compose exec` uses a local socket that the image trusts, so your SQL runs without a password check. `node check-auth.mjs` connects over TCP from a separate container and shows that a wrong password is rejected. The password is the one you used when the volume was first created.

## Surviving a new container

```sh
docker compose down
docker compose up -d --wait --wait-timeout 90
node check.mjs --persisted
```

With `--persisted`, the checker only reads. The rows must already be on disk, and the container that wrote them is gone, so they came from the volume.

`node verify-recreation.mjs` automates this. It replaces only the `db` container, fails if the container ID did not change, and checks the rows and the password before and after.

If a check fails, first find out whether the database is running: use `docker compose ps` and `docker compose logs db`.

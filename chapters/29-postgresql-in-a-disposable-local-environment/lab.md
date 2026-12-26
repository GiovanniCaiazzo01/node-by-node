# Lab — Keep a row when the container goes away

Add one marker to the local `support_desk` database, make its SQL file safe to rerun, and prove that the row survives replacing the container. Complete the [chapter setup](./README.md#292-start-and-speak-sql) first, and keep the same `DESK_PG_PASSWORD` set.

## Your task

1. Copy [starter.sql](./starter.sql) to `my-answer.sql` in this directory. Replace the TODO with SQL that inserts ID `2` and the exact note `My lab row survives` into `lab_marker`.
2. Make rerunning the file safe: a second run must not fail, add a row or overwrite the existing note. [sql/01_setup.sql](./sql/01_setup.sql) uses the pattern you need.
3. Keep the SELECT at the bottom. Do not edit the Compose file, the setup script or the checker.
4. Run the checks:

   ```sh
   node check.mjs ./starter.sql        # should fail: the TODO is incomplete
   node check.mjs ./unsafe-update.sql  # should fail: it overwrites an existing note
   node check.mjs ./my-answer.sql      # should pass after your change
   node check.mjs ./my-answer.sql      # should pass again
   ```

5. Run `node check-auth.mjs`. It must accept your password and reject a wrong one over TCP. If it fails, read [which connection checks the password](./README.md#293-which-connection-checks-the-password) before you delete anything.
6. Replace the container, then check the rows without running your SQL again:

   ```sh
   docker compose down
   docker compose up -d --wait --wait-timeout 90
   node check.mjs --persisted
   ```

   Do not add `-v` or `--volumes` to `down`. As an alternative to this step, run `node verify-recreation.mjs`.

## What the checker does

The checker first stores row `2` with a different note and runs your file. The note must stay unchanged. It then deletes row `2` and runs your file twice: the first run must insert the row and the second must succeed too. Row `1` must keep its note throughout.

Finally it runs [sql/03_expected_error.sql](./sql/03_expected_error.sql) and expects `psql` to exit with code `3`, then confirms that a new query still works.

The checker changes the marker table, so keep nothing important there. If Docker is missing or the database is stopped, every check fails, whatever your SQL says.

## Explain in your own words

- Why does `docker compose down` preserve the row?
- Why is `pg_isready` not enough to prove that the table exists?
- Why does `ON_ERROR_STOP=1` matter to a checker?

Then compare your answer with the [explained solution](./solution.md).

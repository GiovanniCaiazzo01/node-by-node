# Solution — Expand, backfill, then enforce

After attempting the [lab](./lab.md), compare your SQL with [solution-v002.sql](./solution-v002.sql).

First we add a nullable `priority` column without a default. Existing rows initially have no value for that new column. We then use one `UPDATE ... CASE` to map each ticket's old urgency into the new number. This preserves the meaning of every ticket.

Only after the backfill do we add `DEFAULT 2`. That default helps *future* inserts that omit the field. Compare [unsafe-no-backfill.sql](./unsafe-no-backfill.sql): adding `NOT NULL DEFAULT 2` at once can succeed, but all existing tickets get 2, including those with high or low urgency.

We next add a named check. `NOT VALID` lets us separate installation from validation of older rows. `VALIDATE CONSTRAINT` checks the existing table; new and updated rows are checked immediately. Finally, `SET NOT NULL` closes the null gap that an ordinary `CHECK` alone cannot close. On a large table, run these steps in separate transactions, as the chapter explains.

The last statement records migration version 2. The [unsafe missing-ledger file](./unsafe-no-ledger.sql) changes the table without this record. A later migration runner could decide the database is still at version 1 and try a conflicting change.

`urgency` stays in place on purpose. Dropping it should wait until no running application version reads or writes it.

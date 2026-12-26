# Verification record: 37. Indexes and EXPLAIN

Dated evidence for [the lesson](../../chapters/37-indexes-and-explain/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

Official PostgreSQL 18 material reviewed **2026-11-12**:

- [Indexes: introduction](https://www.postgresql.org/docs/18/indexes-intro.html)
- [B-tree and other index types](https://www.postgresql.org/docs/18/indexes-types.html)
- [Multicolumn indexes and skip scan](https://www.postgresql.org/docs/18/indexes-multicolumn.html)
- [Indexes and ORDER BY](https://www.postgresql.org/docs/18/indexes-ordering.html)
- [Using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html) and [EXPLAIN statement](https://www.postgresql.org/docs/18/sql-explain.html)
- [CREATE INDEX](https://www.postgresql.org/docs/18/sql-createindex.html) and [ANALYZE](https://www.postgresql.org/docs/18/sql-analyze.html)
- [pg_index catalog](https://www.postgresql.org/docs/18/catalog-pg-index.html), [pg_am catalog](https://www.postgresql.org/docs/18/catalog-pg-am.html)

The checker reads each key’s sort direction with `pg_index_column_has_property`. [PostgreSQL 18 index column properties](https://www.postgresql.org/docs/18/functions-info.html)

**Initial offline verification.** On Debian 13 x86_64 with Node.js 22.16.0, the wrapper passed shell syntax and returned 2 for missing or extra arguments. With Docker absent, that version returned 1 for a valid placeholder answer.

**Local verification, 2026-11-28:** The example returned real query plans and two reference runs passed on PostgreSQL 18.6. The starter and both incorrect candidates exited 1. See [commands and environment](../LOCAL-VERIFICATION.md#verified-postgresql-examples-and-sql-labs).

# 52. Administrative workflows: one shared queue, many decisions

Two customers open tickets. An administrator needs to find an urgent issue without knowing its owner. Another administrator might update that same ticket a moment later. How can we show the shared queue **and** avoid silently overwriting a colleague's decision?

In Chapter 51, every operation was limited to the signed-in person's own tickets. This chapter uses the server-verified `admin` role from Chapter 50 for two operations: browse a shared ticket queue, and move a ticket through its allowed statuses. We test those rules without a database first.

## 52.1 An administrator is not a client-selected role

A **principal** is the account identified by a verified session. Our admin service trusts the principal it is given. The Fastify adapter in section 52.6 obtains it from the database-backed session and role lookup introduced in Chapters 49–50. A request body saying `{ "role": "admin" }` is not evidence of permission.

For this exercise, an unauthenticated caller receives `unauthenticated`, a valid `user` receives `forbidden`, and a verified `admin` may search the global queue or change a status. The HTTP layer maps these to 401 and 403. These checks live in the service, not in the repository. The repository has a separate job: carry out a permitted operation safely.

The [service](./admin.mjs) returns only `id`, `ownerId`, `title`, `description` and `status`. It never returns an internal note. An administrator may see ticket owners in this exercise; a different privacy policy may need narrower access.

## 52.2 Filter a list without making it unbounded

The search operation accepts four optional filters:

| Field | Meaning | This exercise's rule |
| --- | --- | --- |
| `status` | One workflow state | `open`, `in_progress` or `resolved` |
| `q` | Literal text found in title or description | Trimmed, 1–80 characters |
| `after` | Last ticket ID from the preceding page | Positive integer |
| `limit` | Maximum records in this page | Default 3, maximum 20 |

Unknown fields and invalid values are rejected. Text search is a case-insensitive substring match. Searching for `100%` means exactly those characters; the `%` is not a wildcard.

The memory adapter sorts by **ascending unique ID** before taking a page. It fetches one extra match to determine `hasMore`, returning a `nextAfter` ID only when another page exists. This is a simple form of **keyset pagination**: the next request asks for rows with an ID greater than the last seen ID, not for row 21 after skipping 20 rows. With an index on the ID, a late page of the unfiltered queue starts as quickly as the first.

Pages are not a snapshot. If a ticket's status changes between two calls, a search filtered by status can miss it, or include it when an earlier page would not have.

## 52.3 Update a status without a stale overwrite

The ticket workflow for this lesson is intentionally small:

```text
open -> in_progress -> resolved
```

A ticket cannot skip a step or leave `resolved`. Only an administrator may request a transition. The request includes both the status they last saw (`expectedStatus`) and the next `status`:

```json
{ "expectedStatus": "open", "status": "in_progress" }
```

Suppose two administrators both saw `open`. The first changes the ticket to `in_progress`. The second request is now **stale**: it still expects `open`. The repository's `changeIfStatus(id, expectedStatus, status)` performs the check and the change in one operation. A mismatch returns `null` and the service reports `conflict` (HTTP 409). A missing ticket also gives `conflict` here, because the update cannot tell the two cases apart without another query.

```mermaid
sequenceDiagram
    participant A as Admin A
    participant T as Ticket 101
    participant B as Admin B
    T-->>A: status is open
    T-->>B: status is open
    A->>T: expect open, set in_progress
    T-->>A: 200, now in_progress
    B->>T: expect open, set in_progress
    T-->>B: 409, no longer open
```

In PostgreSQL, this is a **conditional write**:

```sql
UPDATE tickets
SET status = $3
WHERE id = $1 AND status = $2
RETURNING id, owner_id, title, description, status;
```

The parameters are the ticket ID, the expected old status and the next status. If no row comes back, nothing changed. The check and the write happen in one statement, so this holds even when another process updates the same row.

## 52.4 Run the small example and its failure case

From this chapter directory, with Node.js 22 or newer:

```sh
node example.mjs
node --test admin.test.mjs
node check.mjs memory.mjs
node check.mjs unsafe-stale-write.mjs
```

The example should print:

```text
10,11 11
12 null
forbidden
in_progress
conflict
```

The reference checker should print `PASS: admin search, paging, authorization and stale-update safety` and exit zero. The last command uses a repository that discards the caller's expected status. It should fail with `stale update must conflict` and exit one. A test that checked only the first update would miss the bug.

The checker imports candidate code into its own process, so run only files you trust.

## 52.5 Practice before reading the solution

Complete the [independent lab](./lab.md) using [starter.mjs](./starter.mjs), then compare the [explained solution](./solution.md). Try a ticket owned by someone else, a text query containing `%`, two pages and two attempted status updates using the same old status. Ask yourself which part proves a user is an administrator, and which part prevents a stale write.

## 52.6 Bring the queue behind an authenticated HTTP boundary

Now we keep the same service functions and replace only the repository. [sql.mjs](./sql.mjs) uses the disposable `desk_ch52_lab` schema. It implements `search()` and `changeIfStatus()` with parameterized SQL, and `findActiveSession()` joins a session digest to the account's **current** role. The [HTTP routes](./routes.mjs) authenticate in an `onRequest` hook with the token parser from Chapter 49 and the trusted-principal function from Chapter 50. No request header or body can declare an administrator role.

An authenticated administrator can call:

```http
GET /admin/tickets?status=open&q=100%25&limit=2
Authorization: Bearer <64-hex-character-token>
```

The response contains a bounded page and an optional cursor:

```json
{"tickets":[{"id":102,"ownerId":2,"title":"100% upload","description":"Capacity","status":"open"}],"nextAfter":null}
```

A status change uses `PATCH /admin/tickets/101/status` with JSON `{"expectedStatus":"open","status":"in_progress"}`. The server returns 200 on a successful transition, 409 when the stored status no longer matches, 400 for invalid input, 401 for an invalid or expired session and 403 for a signed-in user without administrator permission.

As in Chapter 50, IDs and the `after` cursor stop at 2147483647, the largest PostgreSQL `integer`. Both the HTTP parser and the service reject anything larger.

### Literal search needs more than parameter binding

SQL parameters protect the query *structure*, but `%` and `_` still have special meaning **inside** an `ILIKE` pattern. [sql.mjs](./sql.mjs) chooses `!` as an explicit pattern escape and transforms `100%` into `%100!%%`. With `ESCAPE '!'`, that matches the literal percent sign between `100` and the final any-text wildcard. It also escapes `_` and `!`. For non-ASCII text, `ILIKE` follows the database locale and can differ from JavaScript's `toLowerCase()`.

A pattern that starts with `%` cannot use an ordinary B-tree index, so PostgreSQL has to test the text of each candidate row. That is fine for a small queue. For a large one, look at the [`pg_trgm` extension](https://www.postgresql.org/docs/18/pgtrgm.html) or full-text search.

### A single SQL statement is the concurrency boundary

[sql.mjs](./sql.mjs) uses `UPDATE ... WHERE id = $1 AND status = $2 RETURNING ...`. PostgreSQL checks the expected status as part of the update. Two administrators who send the same old status see one success and one conflict. A `SELECT` followed by an unconditional `UPDATE` could let both succeed. The [unsafe candidate](./unsafe-no-stale.mjs) shows that failure by dropping the expected-status condition.

### Practice with a disposable PostgreSQL 18 instance

From this chapter folder, with the disposable Chapter 29 PostgreSQL 18 instance at `127.0.0.1:55432`, run:

```sh
npm ci
npm run test:offline
npm run test:auth     # anonymous requests are refused before parsing
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=desk_local PGDATABASE=support_desk
export PGPASSWORD="$DESK_PG_PASSWORD"
npm test
npm run test:unsafe  # expected failure: a stale update is accepted
```

`check-http.mjs` uses stored sessions to check administrator and user access, literal search, cursor pages, role downgrade, expiry and two competing updates. The checker prints `PASS` after cleanup. Exit code `1` means a failed assertion or cleanup. Exit code `2` means a setup problem: missing dependencies, an unavailable database or a leftover lab schema. It removes only the `desk_ch52_lab` schema it created.

One thing is missing for real administrative work: a record of who changed what. Chapter 47 showed how to write such an event in the same transaction as the change.

**Recap:** a shared queue needs a verified administrator, search needs bounds, pagination needs a unique order, and a status change needs a conditional write.

[Previous chapter](../51-support-desk-crud/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../53-openapi-and-contract-first-thinking/README.md)

## Further reading

- [PostgreSQL 18 pattern matching](https://www.postgresql.org/docs/18/functions-matching.html): `ILIKE` wildcards and `ESCAPE`.
- [PostgreSQL 18 LIMIT and OFFSET](https://www.postgresql.org/docs/18/queries-limit.html): why paging needs a unique order and why large offsets are slow.
- [PostgreSQL 18 UPDATE](https://www.postgresql.org/docs/18/sql-update.html): conditional writes and `RETURNING`.
- [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html): server-side checks and deny by default.

[Verification record](../../docs/verification/52-administrative-workflows.md)

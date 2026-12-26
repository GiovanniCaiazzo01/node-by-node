# Explained solution — Test the boundary, not just the return value

The full reference test file is [integration.test.mjs](./integration.test.mjs). You can keep your own shorter tests in `starter.test.mjs`: the goal is to protect the same promises, not to copy every line.

For **cross-owner access**, `getTicket`, `editTicket` and `deleteTicket` must all produce `not_found` for Bob when he requests Alice's ticket. The reference saves `repo.snapshot()` before those calls and compares it afterward. That second assertion catches unauthorized writes even if an API mistakenly returns a denial.

For **forged fields**, the CRUD service accepts title and description, not an owner ID from the request body. Expecting `invalid` is useful, but checking that there is still no new row proves the attempt had no effect.

For **administrative permissions**, `listAdminQueue` and `changeTicketStatus` accept principals from a verified boundary. The test deliberately gives Alice an ordinary user role and expects `forbidden`. It also compares state, because permission checks are about both reading and changing protected resources.

For **stale updates**, call the administrator function twice with the same `expectedStatus`. The first call succeeds; the second reports `conflict`. The final assertion reads the new status through the **owner service**. This is where an integration test offers more information than tests of the administrator function alone: two parts of the application see the same record.

Finally, create a fresh fixture for each test. The reference has an additional case that deletes a ticket in one fixture and confirms a second fixture still contains it. It also verifies that `internalNote` stays out of responses. These extra cases check test independence and response privacy.

## Extension solution — A shared HTTP and SQL fixture

[app.mjs](./app.mjs) registers the Chapter 51 and 52 route modules on **one** Fastify instance. [sql.mjs](./sql.mjs) gives those modules one repository backed by the same PostgreSQL tables. Both routes therefore see the same ticket state, without a duplicate version of their domain rules.

[check-http.mjs](./check-http.mjs) saves a SQL snapshot before the unauthenticated/forbidden/invalid write attempts and compares the stored rows afterward. A 404 or 403 response by itself would not detect a handler that changed a ticket before returning an error. The same principle applies after stale changes, role downgrades and session expiry.

The two administrator requests are initiated together with `Promise.all`. The database operation is a single conditional `UPDATE ... WHERE id = $1 AND status = $2 RETURNING ...`. If the first request changes `in_progress` to `resolved`, the second finds no row still in `in_progress`. The correct observable result is one success and one conflict, followed by an owner read showing `resolved`. Either administrator may win, so the test sorts the two status codes before comparing them.

The checker rejects unexpected database settings and refuses an existing fixture schema. It removes a schema only if this invocation created it, checks for its absence, then closes the pool. Route queries use several pooled connections, so one outer test transaction could not undo their writes. The second run of the checker passes only if the first cleaned up.

# Explained solution — Five methods, one ownership boundary

The reference [memory.mjs](./memory.mjs) copies the input records into a private `Map`. The helper `owned(id, ownerId)` returns a stored record only when its owner matches the authenticated account. That same helper is used by **read, edit and delete**. A missing row and a row belonging to Bob both return `null`, so Alice cannot learn which one exists from the public service result.

`createOwned` assigns the new ID and status `open`, using the trusted account ID passed by the service. It never reads an owner ID from the new-ticket payload. `listOwned` filters by owner, sorts by ID for this exercise and returns fresh copies. In SQL, an identity column replaces `nextId`, and the order needs an explicit `ORDER BY`.

`editOwned` changes the stored row only after ownership succeeds. The service's [validatedFields](./service.mjs) logic rejects empty patches, unknown fields, non-string fields and strings outside the documented limits. A partial patch updates only keys that were actually supplied; it does not reset title or description unnecessarily. `deleteOwned` checks ownership at deletion time, removes just one matching record and returns a boolean that the service maps to `deleted` or `not_found`.

The service projects public fields separately, so a diagnostic `internalNote` in the fixture cannot appear in the response. This projection is not a replacement for authorization. The broken [unsafe candidate](./unsafe-unscoped.mjs) uses an unrestricted snapshot for `findOwned`; the checker fails immediately on an unauthorized read. It also checks denied writes and the stored state so a status-only test would not hide data loss.

Run `node example.mjs`, `node --test service.test.mjs` and `node check.mjs memory.mjs` to verify the reference offline. To test your work, run `node check.mjs my-repository.mjs`.

## The persistent counterpart

The [SQL repository](./sql.mjs) preserves the service contract from the memory implementation. An account ID comes from a database-backed session check, not an owner ID in the HTTP body. `INSERT ... RETURNING` obtains the generated ticket ID and default status; `SELECT ... WHERE owner_id` lists only the session owner's tickets. Reads and updates filter on both ticket ID and owner, so an inaccessible row produces no result. `DELETE ... RETURNING id` answers whether a permitted row was actually removed without a separate read that could become stale.

For partial updates, `COALESCE($3::text, title)` keeps the existing title when the service did not receive one. This relies on the service rejecting client-supplied null values; null is used only as an internal *omitted field* marker. The SQL list uses `ORDER BY id ASC LIMIT 100` rather than the memory adapter's unlimited scan, because an unlimited result set grows with the data. Chapter 52 shows keyset pagination, which lets a client reach the remaining rows.

The [Fastify routes](./routes.mjs) use Chapter 49's token verification and Chapter 50's trusted-principal helper. They never grant Chapter 51 self-service admin users access to other owners' tickets. The [HTTP checker](./check-http.mjs) covers this boundary on a disposable database. Compare the unsafe [SQL candidate](./unsafe-unscoped-sql.mjs): its unscoped `findOwned` lets a valid session read another person's ticket.

# Explained solution — A compensating cleanup request

[solution.mjs](./solution.mjs) exports the reference [workflow](./workflow.mjs). Storage and SQL are separate injected dependencies, so the checker can fail each step without a Cloudinary account.

First, authenticate, validate the ticket ID and authorize the action. The ticket ID must fit PostgreSQL's positive `integer` range; a larger value is rejected before authorization, even though JavaScript can represent it. No bytes leave the server if permission is denied. Next, allocate a provider name on the server. A fresh ID avoids reusing somebody else's asset when a client repeats a filename. The injected provider uses an authenticated delivery type; the SQL row stores only identifiers and a few metadata fields.

After `store.upload` succeeds, a failed `records.insert` leaves a stored asset with no durable pointer. The `catch` block calls `store.remove` using the **same server-allocated public ID**. If that cleanup is confirmed, the original database error is propagated. If cleanup fails, the workflow throws `CleanupPendingError` with `publicId`, original `cause`, and `cleanupError`. A caller can now distinguish a normal failed request from one requiring follow-up. That error lives only in memory. If the process dies, the record of the orphan dies with it, which is why the [PostgreSQL adapter](./postgres-records.mjs) writes the operation down before the upload.

The [starter](./starter.mjs) implements only the happy case, so it leaves an orphan when insertion fails. The [candidate checker](./check.mjs) verifies success, denied ownership, cleanup after failed insert, and an unconfirmed deletion. The [Cloudinary adapter](./cloudinary-store.mjs) uses the SDK's streamed upload and matching `destroy` options, and its tests replace the SDK with a fake stream.

**If the outcome is unknown:** a network error during `COMMIT` may hide a successful insert, and deleting the asset would then break a real attachment. An upload can also succeed without a response. In both cases keep the asset, look up the recorded operation in both systems, and repair it from what you find.

## Extension solution — Wait for the stream and the provider together

In the first case the provider knows the upload failed, but the `Writable` has not finished. Awaiting `pipeline()` first can hang and hide that error. The adapter attaches a rejection handler to the provider response, destroys the destination when it rejects, and awaits both the pipeline and provider result with `Promise.all()`. Destroying the writable lets the pipeline stop the source too. 

In the second case, `pipeline()` rejects for the unreadable source and tears down the destination even if the provider never calls back. `Promise.all()` propagates that rejection without waiting for the silent callback.

In the third case no pipeline exists yet, so nothing else will close the source. The adapter's `catch` block destroys it and rethrows the SDK error.

None of these errors tells you what Cloudinary stored. The bytes may have arrived before the local failure, so check the allocated public ID before deciding to delete or retry.

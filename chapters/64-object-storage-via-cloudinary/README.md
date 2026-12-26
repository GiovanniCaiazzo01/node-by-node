# 64. Object storage via Cloudinary

A customer attaches a screenshot to ticket 12. Cloudinary accepts the image, but PostgreSQL fails while saving the attachment record. The provider now holds an image that Support Desk cannot find. How do we keep track of files when **storage and database writes are separate operations**?

This is Chapter 62's dual-write problem again, with an image provider in place of the queue. We will upload an image, save the provider's identifiers in SQL, and handle a failure between the two. You do not need a Cloudinary account: the exercises use a simulated provider, and this code has never been run against the live Cloudinary service.

## 64.1 Two systems, two kinds of state

Cloudinary stores the image bytes and returns two identifiers. The **asset ID** never changes. The **public ID** is a name we choose, and it can be changed later. PostgreSQL stores a small attachment record: ticket ID, asset ID, public ID, byte count, resource type and delivery type.

A support ticket may contain private information. Cloudinary's default `upload` delivery type is public: anyone with the URL can open the image. This lesson uses `type: 'authenticated'`, which requires a signed URL for the original and its transformed versions. Such a URL still works for anyone who receives it, so authorize each viewer first and prefer [links that expire](https://cloudinary.com/documentation/control_access_to_media).

The server generates the public ID; it never uses the browser's filename. A fresh ID for each attachment also prevents one upload from colliding with another. The adapter sets `overwrite: false` as a second guard, but that does not raise an error on a reused ID. Cloudinary returns the existing asset instead, so uniqueness has to come from us.

## 64.2 Observe the partial failure without a cloud account

From this directory with Node.js 22 or newer and no packages installed:

```sh
node example.mjs
node --test workflow.test.mjs cloudinary-store.test.mjs
```

Expected example output:

```text
saved: support-desk/tickets/12/upload-001, authenticated
database failed: cleanup requests 1
cleanup unconfirmed: reconciliation required
```

The [workflow](./workflow.mjs) authorizes the user, uploads through a storage adapter, then inserts the metadata. It returns the record only after both steps succeed.

If the insert definitely fails, the workflow deletes the asset it just uploaded. This is a *compensating action*: a new operation that undoes an earlier one. Unlike a rollback, it can fail too. `CleanupPendingError` then carries the public ID and both errors, so someone can finish the job.

Sometimes the outcome is *unknown* rather than failed. If the connection drops during `COMMIT`, the row may or may not exist. Deleting the image at that point could break a valid attachment, so the PostgreSQL adapter reports `AttachmentCommitUnknownError` and the workflow keeps the image. A lost upload response leaves the same doubt on the Cloudinary side.

## 64.3 The Cloudinary streaming adapter

[cloudinary-store.mjs](./cloudinary-store.mjs) accepts a Cloudinary v2 `uploader`, so tests can pass a fake. It calls `upload_stream()` and moves the bytes with Node.js `pipeline()`. Deletion uses `destroy()` with the same resource and delivery types, because without them Cloudinary looks for a different asset. `invalidate: true` also asks the CDN to drop cached copies, which can take some time.

To use the real service, pass `cloudinary.v2.uploader` from the pinned `cloudinary` package, and keep `CLOUDINARY_URL` in server-side configuration. Add a timeout as well; the adapter has none.

The adapter expects an image that has already been fully validated. Chapter 63 only checked the header, and it consumed the incoming stream doing so. A real service would write the upload to a temporary file, decode it with limits, then open a fresh stream for this step. Whoever creates the temporary file also deletes it.

### What if the upload fails before the stream finishes?

The upload reports in two places. The writable stream says when the bytes have been written. The provider's callback says whether the upload succeeded. A provider can reject an upload while the stream is still open.

If we waited for `pipeline()` first and checked the callback afterwards, an early rejection could leave the request waiting forever. The adapter watches both together:

- When the callback reports an error, it destroys the writable stream, and `pipeline()` then releases the source.
- When the source fails, `pipeline()` rejects even if the provider never calls back.
- When `upload_stream()` throws immediately, the adapter destroys the source itself.

Run `node --test cloudinary-store.test.mjs` to see all three. Destroying a local stream stops the local transfer. It does not prove that Cloudinary stored nothing.

### Reconcile with PostgreSQL

In-memory errors disappear with the process. [The PostgreSQL adapter](./postgres-records.mjs) therefore records each operation *before* the upload, so a crash at any later point leaves a public ID to investigate:

```mermaid
stateDiagram-v2
  [*] --> pending: before the upload
  pending --> attached: metadata committed
  pending --> cleanup_required: insert rejected
  cleanup_required --> cleaned: provider confirmed deletion
```

Inserting the metadata and marking the operation `attached` happen in one transaction on one client. If a deletion fails, the operation stays in `cleanup_required` and can be retried. After an unknown outcome it stays as PostgreSQL left it: `attached` if the commit went through, `pending` if not.

To run this against a real database, use Node.js 22 or newer and the disposable Chapter 29 PostgreSQL. If it is already running on port 55432, keep its `DESK_PG_PASSWORD` exported and skip this block. Otherwise choose a password and start a separate project:

```sh
export DESK_PG_PASSWORD='choose-a-disposable-password'
docker compose -p node-by-node-ch64 -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml up -d --wait db
```

Then run:

```sh
npm ci --ignore-scripts && npm run test:postgres
```

The test creates a short-lived schema and still uses a simulated provider. It triggers a real unique-constraint violation, then loses the reply to the final command once after a commit and once after a rollback. Both times the workflow keeps the image, and a second connection finds the true state. Only the confirmed rollback leads to deletion.

A production service would run a periodic job over old `pending` rows. For each one, confirm that its writer has stopped, then look up the metadata and the provider's asset. Move the operation to `cleanup_required` only when the transaction definitely did not commit. A lookup that fails settles nothing, so leave that row for the next run.

The test removes its schema. If you started the separate project above, remove its container and volume:

```sh
docker compose -p node-by-node-ch64 -f ../29-postgresql-in-a-disposable-local-environment/compose.yaml down -v
```

## 64.4 Lab: clean up an orphaned attachment

Read the [lab](./lab.md), then copy [starter.mjs](./starter.mjs) to your own file. The starter works when everything succeeds, but leaves an orphaned image when the insert fails.

```sh
node check.mjs ./starter.mjs    # expected FAIL: missing cleanup
node check.mjs ./solution.mjs   # expected PASS
```

The checker runs the file you give it, so use it only on code you trust. After attempting the lab, read [solution.md](./solution.md).

**Recap:** store the bytes with the provider and a small reference in SQL. Authorize before uploading and keep private assets restricted. Delete the upload when you know the insert failed; when you do not know, check first.

[Previous chapter](../63-multipart-uploads-and-streaming-safety/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../65-google-sign-in-with-openid-connect/README.md)

## Further reading

- [Cloudinary Node.js SDK](https://cloudinary.com/documentation/node_integration): installation and credentials.
- [Uploading from Node.js](https://cloudinary.com/documentation/node_image_and_video_upload): includes `upload_stream`.
- [Upload API reference](https://cloudinary.com/documentation/image_upload_api_reference): upload and destroy parameters.
- [Media access control](https://cloudinary.com/documentation/control_access_to_media): authenticated assets, signed URLs and expiring links.

[Verification record](../../docs/verification/64-object-storage-via-cloudinary.md)

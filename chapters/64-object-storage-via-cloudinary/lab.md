# Lab — Save an attachment without hiding a storage orphan

A verified customer attaches an already fully validated image to ticket 12. Uploading to Cloudinary succeeds, but inserting attachment metadata into SQL fails. Without compensation, the image is stored but unreferenced.

Copy `starter.mjs` to `my-attachment.mjs`. Export:

```js
export function createAttachmentWriter({ store, records, mayAttach, allocateId })
```

The function must return an async `attach({ actor, ticketId, source })` function. `store` provides `upload({ source, publicId })` and `remove({ publicId })`. `records` provides `insert(record)`. `mayAttach(actor, ticketId)` is the trusted authorization callback. `allocateId()` produces a server-generated unique alphanumeric/hyphen ID.

Requirements:

1. Reject missing actors, ticket IDs outside PostgreSQL's positive `integer` range (`1`–`2147483647`) and unauthorized access **before** upload. Reject a nonstream source.
2. Allocate a `support-desk/tickets/<ticketId>/<generatedId>` provider public ID. Ignore names supplied by the client; never accept an arbitrary public ID from the request.
3. Upload an already verified source. Store only `ticketId`, `assetId`, `publicId`, `bytes`, `resourceType: 'image'` and `deliveryType: 'authenticated'`. Require the allocated public ID, a non-blank string `assetId`, a positive safe integer byte count and the expected resource and delivery types. Leave an unexpected receipt for reconciliation without inserting metadata or deleting the asset.
4. Return metadata only after `records.insert` succeeds.
5. On a **definite** insert failure, request `store.remove` for the same new public ID and propagate the original insert error. If cleanup also fails, expose `publicId` and both original errors. You can use `cause` for the insert error and `cleanupError` for the removal error, or use an `AggregateError` with both errors and a `publicId` property.

Run from this directory:

```sh
test -e my-attachment.mjs || cp starter.mjs my-attachment.mjs
node check.mjs ./my-attachment.mjs
node check.mjs ./solution.mjs
node --test workflow.test.mjs cloudinary-store.test.mjs
```

The starter should fail because it leaves the uploaded asset after the SQL error. The checker observes the data sent to `records.insert` and verifies rejection for a mismatched provider receipt. You can use ordinary errors for invalid input. In this lab a rejected `records.insert()` always means that nothing was saved. What should your function do differently if the outcome were unknown?

## Extension — Two ways for a stream to stop

The `cloudinary-store.mjs` adapter has two independent signals: the writable stream and the provider callback. Predict what should happen if an injected `upload_stream()` returns a `Writable` whose `final()` calls the provider callback with `Error('rejected')` **without** calling its own completion callback. Will an implementation that awaits `pipeline()` before observing the provider callback reject, resolve or wait?

Now predict the opposite case: the staged readable emits an error and the provider never calls back. Should the adapter keep waiting for a provider response?

Predict what happens to an already-open source file if `upload_stream()` throws before returning a writable stream. Which part of the adapter owns cleanup at that point?

Run `node --test cloudinary-store.test.mjs` after making your predictions. Describe which signal fails in each case, and why destroying the local streams cannot prove that the remote upload was undone. No Cloudinary credentials are needed.

# Lab — Inspect a ticket attachment as bytes arrive

A client sends a PNG attachment to Support Desk. It also supplies a filename and says `Content-Type: image/png`. Neither claim proves the bytes are an image. Your task is to **inspect a stream under a byte budget** before deciding whether to accept it.

Copy `starter.mjs` to `my-upload.mjs`. Keep the exported function:

```js
export async function inspectPngFile(source, { maxBytes = 65536, signal } = {})
```

Rules:

1. Accept a Node byte Readable. Do **not** concatenate the whole file or use `toBuffer()`.
2. Count bytes across arbitrary chunk boundaries; reject data that would exceed `maxBytes` with a useful error.
3. Keep only the first 24 bytes for inspection. Require the eight PNG signature bytes, the 13-byte `IHDR` length and the `IHDR` marker. Read positive 32-bit width/height from those bytes and reject either over 2048 or more than four million pixels.
4. Reject missing, truncated or wrong headers. Propagate source failures and honor an optional `AbortSignal`.
5. Return `{ bytes, width, height }`. You need no filename and write nothing to disk.

Run from this chapter directory:

```sh
test -e my-upload.mjs || cp starter.mjs my-upload.mjs
node check.mjs ./my-upload.mjs
node check.mjs ./solution.mjs
node --test upload.test.mjs
```

The checker tests files exactly at the byte budget and one byte above it. It also checks that a failed source passes its error through and that aborting during the read rejects the operation.

The starter fails because it trusts the upload rather than checking the first bytes. Passing means the header and size are acceptable; a file can still be corrupt or hostile after byte 24.

## Extension: reject an unread multipart file

Once your byte inspector works, look at [fastify-route.mjs](./fastify-route.mjs). The route rejects a file part when its field name is not `attachment` or its declared MIME type is not `image/png`. A rejected stream can still have unread bytes. Predict what could happen if the handler throws **before consuming** it.

Read [drain-rejected-file.mjs](./drain-rejected-file.mjs). Explain why it starts flowing, waits for completion and propagates a broken stream instead of returning immediately. Why is this safe only when the parser enforces a per-file size limit?

Use `node --test drain-rejected-file.test.mjs` to check the standalone Node stream helper. Then predict the status codes for `text/plain` in the `attachment` part and for a correct PNG in a part with another name. Check them with `npm ci` and `npm run test:live`, then read the [explanation](./solution.md#extension-rejected-file-streams).

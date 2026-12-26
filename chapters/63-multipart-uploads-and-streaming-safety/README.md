# 63. Multipart uploads and streaming safety

A customer attaches a screenshot to a support ticket. The request claims it is a PNG file called `screenshot.png`. What stops a client from sending a huge body, a different file type, or a filename that points outside our upload directory?

This chapter treats uploads as untrusted streams of bytes. A multipart parser separates the files from the form fields. We count bytes as they arrive and inspect a small content header. Nothing is stored yet; Chapter 64 adds storage and cleanup.

## 63.1 Multipart is a sequence of parts, not one JSON value

[Chapter 24](../24-streaming-request-bodies-and-json-limits/README.md) read bounded JSON bodies. `multipart/form-data` has a different structure: a boundary string separates *parts*, and each part carries either a short form field or a file. The `filename` and `Content-Type` of a part come from the client. They are claims, not a safe path or proof of content.

Fastify does not parse multipart by default. Its official `@fastify/multipart` plugin provides `request.parts()`, an async iterator over the parts. Each file part exposes a byte stream.

Limits need care here. A request may contain many small parts even when each one is below its limit, so bound the number of files, fields, parts and headers as well as the size of each file. Do not rely on Fastify's JSON `bodyLimit` to cap a multipart request.

For this lesson we allow one file part named `attachment`, no text fields, 64 KiB of file data, and images up to 2048 pixels per side and 4 million pixels in total. A real service would allow larger images. We authenticate the user and check access to the ticket before reading the file.

## 63.2 Read the header without buffering the file

Run from this chapter directory with Node.js 22+:

```sh
node example.mjs
node --test upload.test.mjs
```

The [example](./example.mjs) sends a one-pixel PNG in three-byte pieces to [the stream inspector](./solution.mjs). Expected output:

```text
accepted: 1x1, 68 bytes
rejected: file does not have a PNG header
```

The first eight bytes of a PNG are a fixed signature. The `IHDR` chunk that follows declares the width and height. The inspector keeps only a 24-byte prefix and a byte counter, never the whole file. It checks each incoming Buffer against the remaining budget before copying anything. `pipeline()` handles backpressure, aborts and errors, as in [Chapter 15](../15-streams-and-backpressure/README.md).

**A valid-looking header is not a valid image.** This check rejects obvious mismatches early. It does not decode pixels, verify later chunks or look for hidden content, and a small file can still expand to a huge bitmap. Before publishing an upload, decode it fully in a separate step with CPU, memory and pixel limits, and preferably re-encode it.

## 63.3 Connect the policy to a Fastify multipart route

[fastify-route.mjs](./fastify-route.mjs) puts the parser and inspector together. It sets `files: 1`, `fields: 0`, `parts: 1`, `fileSize: 65536` and at most 16 header pairs. It then works in this order:

1. `getVerifiedActor` and `mayAttach` authenticate the user and authorize the ticket. The caller supplies both functions, using the sessions and ownership checks from Chapters 49–50.
2. The part name and claimed MIME type must match.
3. The inspector checks the actual bytes.
4. The route returns a receipt. It stores nothing and never uses the client's filename.

Ticket IDs follow [Chapter 50](../50-authorization-and-resource-ownership/README.md): decimal digits without a leading zero, up to PostgreSQL's `integer` maximum of `2147483647`. Anything else gets 400 before the authorization check. A valid ID the user may not access gets 403.

When a file exceeds the limit, the parser forwards the allowed prefix and marks the stream as truncated. The inspector checks that flag before it looks at the header, so an oversized file gets 413 even if its content is also wrong.

### Rejecting a file does not consume it

If the handler throws because of a wrong field name, the file stream is left unread. The multipart parser can then wait for a reader that never comes, and the request hangs. For the two early rejections, [drainRejectedFile()](./drain-rejected-file.mjs) discards the remaining bytes with `resume()` and waits for the end with `finished()`. This is safe only because the parser already limits the file size.

First check the plain Node.js streams, then the real Fastify route:

```sh
node --test upload.test.mjs drain-rejected-file.test.mjs
npm ci
npm run test:live
```

[fastify.test.mjs](./fastify.test.mjs) sends multipart bodies through Fastify's `inject()`. The [cancellation test](./upload-cancellation.test.mjs) opens a real loopback connection, cancels an upload halfway and checks that its stream closes. It then confirms that the next upload succeeds.

Keep `@fastify/multipart` up to date. Upload parsers handle hostile input directly, and [this one has had security fixes](https://github.com/fastify/fastify-multipart/security/advisories).

## 63.4 Practice the failure before adding storage

Follow the [lab](./lab.md). The [starter](./starter.mjs) counts bytes without enforcing the maximum and trusts the declared file type.

```sh
node check.mjs ./starter.mjs    # expected failure for fake PNG
node check.mjs ./solution.mjs   # expected pass
```

The checker imports and runs the file you give it, so use it only on code you trust. The [lab extension](./lab.md#extension-reject-an-unread-multipart-file) covers the unread-stream problem, and the [solution](./solution.md) explains both parts.

Streaming limits memory per upload, not the number of uploads or how long they take. A public service also needs request timeouts, a cap on concurrent uploads and a body limit at the proxy.

**Recap:** bound how many parts a request can send as well as how many bytes each file can contain. Ignore client filenames and treat `Content-Type` as a hint. Authorize before reading, and always consume or destroy a file stream you reject.

[Previous chapter](../62-the-dual-write-problem-and-outbox/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../64-object-storage-via-cloudinary/README.md)

## Further reading

- [@fastify/multipart](https://github.com/fastify/fastify-multipart#readme): the parts iterator, limits and stream consumption.
- [Node.js `pipeline`](https://nodejs.org/api/stream.html#streampipelinesource-transforms-destination-options): error handling and cleanup.
- [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html): what a production upload endpoint must consider.

[Verification record](../../docs/verification/63-multipart-uploads-and-streaming-safety.md)

# Explained solution — A small bounded header inspector

[solution.mjs](./solution.mjs) implements the lab using `pipeline()` and a Writable. The Writable receives successive Buffers. For each one it checks `chunk.length` against the remaining byte budget **before** it copies any data. It keeps a 24-byte prefix for the PNG signature, `IHDR` marker and dimensions; the rest of the stream is consumed but not saved.

The check is `chunk.length > maxBytes - size`, so a single large chunk fails immediately. Calling `pipeline(source, sink, { signal })` makes source errors and aborts reject the promise and coordinates stream cleanup. Hand-written `data` listeners would have to do all of that themselves.

After the stream finishes, the inspector checks whether the multipart parser marked it as truncated. The byte counter sees only the prefix that the parser forwarded. If the parser cut the file short, the inspector returns a size error before checking the header and dimensions. A file with the wrong signature, only seven bytes, or a 4096-pixel-wide header fails. It returns metadata only after the whole file has fitted within the limit. Decoding the image is a separate step, because a valid header can precede anything.

Compare with [starter.mjs](./starter.mjs): it sums lengths but ignores the declared budget and returns a fabricated 1×1 size. It looks correct with a valid PNG and accepts anything else as well.

## Extension: rejected file streams

A part with the wrong name or claimed MIME type is invalid before PNG inspection. However, `@fastify/multipart` delegates file streams to Busboy: a file left unread can stop the multipart parser from finishing. Merely throwing a useful `UploadError` does not necessarily finish the HTTP request.

[drainRejectedFile()](./drain-rejected-file.mjs) registers `finished(file, { cleanup: true })`, calls `file.resume()` to discard bytes, and awaits the stream end. Registering completion first avoids missing a quickly ending stream. Errors are rethrown rather than misreported as MIME failures. The parser already limits the file to 64 KiB, so the client cannot keep the drain running with an endless file.

[fastify-route.mjs](./fastify-route.mjs) calls that helper in the wrong-field and wrong-MIME branches, then returns the intended 400 or 415 response. The [Fastify tests](./fastify.test.mjs) check both branches with real multipart payloads. A client that sends its bytes very slowly can still hold the drain open, so the server also needs a request timeout.

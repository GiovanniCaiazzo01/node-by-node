# Explained solution — Count first, parse last

Compare your independent answer with [body.js](./body.js) only after attempting the [lab](./lab.md). It exports `readJsonBody()` and `createBodyServer()`, so the body-reading rule can be checked without an HTTP listener and the listener can be tested over actual loopback HTTP.

`readJsonBody()` validates the chosen byte limit synchronously. It then subscribes to four request events. The `data` handler counts `Buffer.length` before it retains each chunk. If the total would exceed the limit, it pauses the stream and rejects a `BodyError(413, ...)` immediately. That is different from waiting for the client to upload the whole oversized request.

At `end`, the helper checks `request.complete`. Once the complete body is available, `Buffer.concat(chunks, length)` assembles exactly the bounded bytes. A strict UTF-8 decoder catches malformed text; `JSON.parse` catches invalid JSON grammar. A JSON array, a number and `null` are valid JSON, but **not** valid objects for this exercise. These failures all become a 400 response.

The cleanup function unsubscribes from `data`, `end`, `error` and `close` on both success and rejection. A client disconnect can first emit an error and then a close event. The `settled` guard prevents the Promise from settling twice. We check `request.complete` because Node.js emits `close` after a complete request too.

`createBodyServer()` keeps the GET/HEAD behavior by delegating to Chapter 23, and adds POST to the `Allow` header of a 405 on `/tickets`. It validates the media type before reading the new POST body. It then checks the parsed value has only `title`, a nonblank string no longer than 80 code units, and returns a receipt. The ticket is not stored. The response's `Content-Length` is measured with `Buffer.byteLength()` so non-ASCII titles work.

On parse or size failure the adapter sends a 400 or 413 JSON error with `Connection: close`. If the body is still incomplete, it closes the request socket after the reply is flushed. Closing an upload early protects memory but means some clients will observe a connection reset. Two gaps to know about: a compressed body is not decompressed, so it fails as invalid JSON, and `JSON.parse` silently keeps the last value when a key is repeated.

Run these checks from this chapter directory:

```sh
npm start
npm test
CHECK_TARGET=./body.js npm test
CHECK_TARGET=./starter.js npm test   # Expected failure: unfinished starter.
```

If your own answer passes, break it on purpose. For example, count characters rather than bytes, and see whether any test catches the mistake.

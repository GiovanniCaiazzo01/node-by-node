# Lab — Accept a small JSON ticket draft safely

A caller sends `POST /tickets` with a JSON title. Implement the body reader and HTTP adapter so malformed, oversized and interrupted requests are rejected.

Copy [starter.js](./starter.js) to `lab-answer.js`. Keep the working [body.js](./body.js) closed until you have attempted the exercise. Export the three names used by the checker: `MAX_BODY_BYTES`, `readJsonBody`, and `createBodyServer`.

## Required behavior

`MAX_BODY_BYTES` is `256`. `readJsonBody(request, maxBytes = MAX_BODY_BYTES)` reads the byte chunks from a Node.js `IncomingMessage` or a compatible Buffer stream and returns a Promise that resolves to a JSON object.

Check `maxBytes` first: it must be a positive safe integer, otherwise throw `RangeError` synchronously. Reject bodies larger than `maxBytes` with an error whose `.status` is `413`, **before waiting for their end**. Pause the request after crossing the limit. Never retain the oversize chunk.

For a completely received body, join the buffered chunks and decode UTF-8 **strictly** (use `TextDecoder` with `{ fatal: true }`). Reject empty, malformed, non-object or array JSON with `.status === 400`. A request that errors or closes before `request.complete` is true must also reject as interrupted with `.status === 400`. Detach all four listeners (`data`, `end`, `error`, `close`) after the Promise settles. Do not parse JSON per chunk and do not use the deprecated `request.aborted` flag.

`createBodyServer()` returns a fresh, **not-listening** native HTTP server. Reuse [`planRoute`](../23-url-parsing-and-routing/router.js) for requests other than `POST /tickets`. Because this server now accepts POST on `/tickets`, its 405 replies for that exact target must send `Allow: GET, HEAD, POST`.

For the new route, accept `Content-Type: application/json` and optional `; charset=utf-8` (case-insensitive). Otherwise reply 415. On valid JSON accept **only** `{ "title": "..." }`, where title is nonblank and at most 80 JavaScript string code units. Reply `201` with `{"id":"T-draft","title":<original title>}`. Invalid schema or JSON gets 400; oversized body gets 413. JSON responses need `Content-Type: application/json; charset=utf-8`, correct UTF-8 `Content-Length`, and `Cache-Control: no-store`.

Early rejections should not leave unread body data holding a reusable connection open. Send `Connection: close` when the media type is wrong or the body cannot be read. If the body is still incomplete after the response finishes, destroy the request. When the client already disconnected, do not try to send a reply.

## Checks

```sh
cd chapters/24-streaming-request-bodies-and-json-limits
test -e lab-answer.js || cp starter.js lab-answer.js
# Implement the exports in lab-answer.js, leaving starter.js untouched.
CHECK_TARGET=./lab-answer.js npm test
npm test
```

The checker uses real loopback requests plus controlled Buffer streams. It checks both normal and negative paths and that listeners are removed. An unfinished starter should fail. Remove `lab-answer.js` after practice. Set `CHECK_TARGET` only to code you trust, because the checker imports it.

**Think about:** Why is a 256-character limit different from a 256-byte limit? What could go wrong if the server parses JSON after receiving only one chunk? Why might a client fail to receive a 413 after the server closes an oversized upload early?

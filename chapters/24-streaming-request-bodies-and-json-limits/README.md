# 24. Streaming request bodies and JSON limits

A support-desk client wants to submit a new ticket with `POST /tickets`. Until now, our server has only read the request method and URL. What happens when a client sends JSON in the **body**, and how do we stop a large or interrupted upload from consuming our memory?

A request body arrives as bytes over time, not as a ready-made JavaScript object. In this chapter we read a small body from `node:http`, enforce a byte limit, decode UTF-8 strictly, and decide whether the JSON is acceptable. We extend [Chapter 23's router](../23-url-parsing-and-routing/README.md).

## 24.1 Headers describe the body; they are not the body

The `Content-Type` header says which format the sender claims to use. Our new `POST /tickets` route accepts `application/json`, optionally followed by `charset=utf-8`. Other media types receive **415 Unsupported Media Type**. A correct header does not prove that the body is valid JSON.

`IncomingMessage` is a readable stream. It emits `data` events with `Buffer` chunks as bytes arrive. A chunk may contain half a JSON token, multiple tokens, or half of a UTF-8 character. So do not call `JSON.parse` on each chunk. Accumulate a bounded number of bytes and decode once, after the `end` event.

## 24.2 Count bytes before you keep them

Open [body.js](./body.js). `readJsonBody(request, maxBytes)` uses a 256-byte limit by default, small enough to exceed easily in the example. Its `data` listener adds up `chunk.length` and stops collecting as soon as the total exceeds the limit. An oversized body gets **413 Content Too Large**.

```js
length += chunk.length;
if (length > maxBytes) {
  request.pause();
  finish(new BodyError(413, 'request body too large'));
  return;
}
chunks.push(chunk);
```

Count bytes, not JavaScript characters: `é` and `€` occupy more than one byte in UTF-8. We keep the incoming data as `Buffer` objects and call `Buffer.concat(chunks, length)` only after the whole body fits.

Node.js has no default limit on body size, so a server that forgets this check buffers whatever it is sent. Checking the `Content-Length` header can reject some uploads earlier, but a chunked request has no such header. You still need to count.

After reading, `TextDecoder('utf-8', { fatal: true })` rejects malformed byte sequences rather than replacing them silently. `JSON.parse` then turns the text into a value. We require a JSON **object**, not an array, number or `null`. The route then requires exactly one field: a nonblank string `title` of at most 80 UTF-16 code units, which is what JavaScript's `.length` counts.

## 24.3 Completion is different from connection closure

`end` says the stream has finished producing chunks. `request.complete` says whether Node received and parsed the whole HTTP message. When a client disconnects during an upload, the request can emit `error` or `close` without a complete body. Our helper rejects that upload and removes its listeners.

A request's `close` event also fires after normal completion, so it does not mean that something went wrong. Check `request.complete` to tell the cases apart. Older code uses `request.aborted`, which is deprecated.

If a body crosses the limit, our helper pauses the request. The HTTP adapter sends a 413 with `Connection: close`. If the upload is still incomplete once the reply has been sent, the adapter closes the socket rather than reading the rest of the body.

Rejecting early has a cost: **a client that is still uploading may see a connection error instead of the 413**.

A byte limit also does nothing about a client that sends one byte per minute. That needs a timeout, which Chapter 27 configures.

## 24.4 Reply without storing a ticket

`createBodyServer()` handles `POST /tickets` itself and passes every other request to [Chapter 23's `planRoute()`](../23-url-parsing-and-routing/router.js). A valid JSON request produces `201` with a fixed receipt:

```json
{"id":"T-draft","title":"Café access"}
```

Nothing is stored yet, so `GET /tickets` still lists only the original ticket. Real creation needs a database, which starts in Chapter 29.

Adding a method to an existing path has a side effect that is easy to miss. `planRoute()` still believes `/tickets` supports only GET and HEAD, so its `405` reply to `PUT /tickets` would advertise the wrong `Allow` header. The server corrects it to `GET, HEAD, POST`.

Run the [example](./example.js) from this chapter directory:

```sh
npm start
npm test
```

The example posts valid JSON, malformed JSON and an oversized body:

```text
POST /tickets -> 201; {"id":"T-draft","title":"Café access"}
POST /tickets -> 400; {"error":"invalid JSON object"}
POST /tickets -> 413; {"error":"request body too large"}
```

Try the independent [lab](./lab.md), then compare your implementation with the separate [explained solution](./solution.md).

**Recap:** count bytes before you keep them, decode only after the complete message arrives, and clean up on every failure. The media type, the JSON syntax and the shape of the data are three separate checks, and each can fail on its own.

[Previous chapter](../23-url-parsing-and-routing/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../25-calling-other-services-with-fetch/README.md)

## Further reading

- [Node.js HTTP: `message.complete`](https://nodejs.org/api/http.html#messagecomplete): detecting a truncated message.
- [Node.js Streams](https://nodejs.org/api/stream.html#readable-streams): `data`, `end`, `error` and `close`.
- [MDN: TextDecoder](https://developer.mozilla.org/en-US/docs/Web/API/TextDecoder/TextDecoder): the `fatal` option.
- [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.14): 413, 415 and the `Allow` header.

[Verification record](../../docs/verification/24-streaming-request-bodies-and-json-limits.md)

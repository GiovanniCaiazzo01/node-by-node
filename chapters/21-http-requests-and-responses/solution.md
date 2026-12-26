# Explained solution — An HTTP response plan

See [solution.js](./solution.js) after attempting the [lab](./lab.md). The [runnable example](./example.js) uses the same function.

Start by validating the shape of the two request properties. The function assumes the network layer has already parsed the method and path; rejecting non-strings catches mistakes in our own code.

Next, decide **which resource** the request addresses. For a path outside `/health` and `/tickets/T-42`, return 404. For a recognized path with an unsupported method, return 405 and an `Allow` header listing the supported methods. The path is checked first, so an unknown path gets 404 even when the method is unsupported too.

For a successful ticket read, build the JSON *before* calculating `Content-Length`. A string's `.length` counts JavaScript UTF-16 code units, not transmitted UTF-8 bytes. `'Café access'` has a non-ASCII character, so `Buffer.byteLength(body, 'utf8')` exposes the difference. Return a new header object each time to prevent caller mutations from changing later results.

`HEAD` uses the same status and headers as `GET`, including the representation's byte length, but returns `''` for the body. Do not calculate its `Content-Length` from that empty body. `204` is different: it describes **no content at all**, so it has no `Content-Length` or `Content-Type` in this exercise.

`jsonReply()` is a small local helper that keeps the 200, 404 and 405 replies consistent.

Check your answer without replacing the reference file:

```sh
CHECK_TARGET=./lab-answer.js npm test
npm test
```

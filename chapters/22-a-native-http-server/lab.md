# Lab — Turn a response plan into a real HTTP server

Chapter 21 returned objects describing HTTP replies. Your task is to make Node.js deliver those replies over a **real loopback HTTP connection**. Work in your own copy of [starter.js](./starter.js), and try it before opening [the solution](./solution.md).

## Contract

Export `createTicketServer()` as a named function. It must:

1. Return a fresh server made with `createServer()` from `node:http`. **Do not call `listen()` inside the factory.** The caller chooses a port and later closes the server.
2. For each request, pass `{ method: request.method, path: request.url }` into the existing [`planTicketReply()`](../21-http-requests-and-responses/solution.js). Pass the raw URL string as the path; do not parse query strings yet.
3. Send the planned status and headers using the HTTP response object, then end with the planned body. Do not replace JSON with plain text or invent additional header values.
4. Preserve HEAD and 204 bodyless behavior, `Content-Length`, `Cache-Control`, and `Allow` as planned in the previous chapter.

There are exactly two known paths: `/health` and `/tickets/T-42`. The server does not read request bodies, parse URLs or authenticate users yet.

## Run the lab

From `chapters/22-a-native-http-server`:

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
# Implement lab-answer.js and leave starter.js unchanged.
CHECK_TARGET=./lab-answer.js npm test
npm test  # independently runs the reference server
```

The checker starts and closes local servers using `127.0.0.1` and port `0` (the operating system selects a free port). It sends **real HTTP requests**. The starter answers everything with `501 Not Implemented`, so it fails most tests until you complete it.

## Consider

Why is `createTicketServer()` separate from `server.listen()`? Why does `Content-Length` on HEAD remain nonzero even though no body bytes arrive? What happens to a test if a server is never closed?

# Explained solution — Wire the HTTP response

Try the [lab](./lab.md) first. The complete working code lives in [server.js](./server.js), while [example.js](./example.js) shows the server's lifecycle.

`createServer()` receives a **request listener**. Node calls that listener when it has parsed an HTTP request. Its first argument is an `IncomingMessage` (with `.method` and `.url`). Its second is a `ServerResponse`, which writes the result. We create the server in a function and return it without calling `.listen()` so both tests and other callers can decide when and where it runs.

Inside the listener, `planTicketReply({ method: request.method, path: request.url })` reuses Chapter 21's contract. There is no second copy of the ticket data or response rules to drift out of sync. The native server supplies method and URL strings; we intentionally treat the URL as an exact string until Chapter 23 introduces parsing and routing.

`response.writeHead(plan.status, plan.headers)` sets the status and headers. `response.end(plan.body)` finishes the message. The planner already returns an empty body for HEAD and 204, and omits forbidden 204 representation metadata. You could choose to end without an argument in those cases; here the planner's empty string is safe. `end()` is important: a client otherwise may wait for the response to finish.

The [example](./example.js) asks Node to listen on port `0` and host `127.0.0.1`. Port `0` lets the operating system assign a free port for this process. Waiting for `'listening'` avoids racing a request against startup. Finally, `server.close()` stops accepting new connections and calls back when the remaining ones have ended.

Run the integration tests:

```sh
npm start
npm test
CHECK_TARGET=./server.js npm test
```

This listener does only synchronous work on fixed data, so there is little that can throw. A handler that awaits a database will need to catch its own errors and answer with a `500`.

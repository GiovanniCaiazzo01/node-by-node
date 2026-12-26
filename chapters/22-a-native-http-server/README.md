# 22. A native HTTP server

Chapter 21 planned what an HTTP response **should say**. But a client cannot call an object in your Node.js process. How do we turn that plan into bytes delivered through a real HTTP connection?

Node.js includes [`node:http`](https://nodejs.org/api/http.html). We will use it directly, without a framework, to run a tiny **Support Desk ticket server**. The goal is to connect Node's request and response objects to the rules we already know.

## 22.1 A server listens for requests

A **server** is a program that accepts connections and responds to incoming requests. `createServer()` creates an HTTP server object. A **request listener** is the function Node calls when an HTTP request arrives.

The listener receives two objects:

- `request` is an `IncomingMessage`: it exposes the parsed method (`GET`, `HEAD` and so on) and the request URL string.
- `response` is a `ServerResponse`: you use it to select the status, set headers and finish the reply.

## 22.2 Reuse the response contract

Open [server.js](./server.js):

```js
import { createServer } from 'node:http';
import { planTicketReply } from '../21-http-requests-and-responses/solution.js';

export function createTicketServer() {
  return createServer((request, response) => {
    const plan = planTicketReply({ method: request.method, path: request.url });
    response.writeHead(plan.status, plan.headers);
    response.end(plan.body);
  });
}
```

The previous chapter already decided whether a request should produce a ticket, `404 Not Found`, `405 Method Not Allowed` or `204 No Content`. Here, `writeHead()` provides the status and headers, and `end()` finishes the actual HTTP response. We reuse `Content-Length` and `Allow` rather than reimplementing their rules.

Two small details matter. First, `request.url` is the request target as a string, not a URL object. For now we compare **exact paths**. `/tickets/T-42?view=full` is not the same string as `/tickets/T-42`, so this server returns 404 for it. We will parse and route URLs in Chapter 23. Second, the server factory does **not** call `listen()`: creating a server and making it accept traffic are separate steps.

## 22.3 Start locally, make a request, close

Run [example.js](./example.js) from the chapter directory:

```sh
cd chapters/22-a-native-http-server
npm start
```

The script calls `server.listen(0, '127.0.0.1')`. `127.0.0.1` is the IPv4 **loopback address**, which limits the listening socket to this machine. Port `0` asks the operating system to assign an available port; after the `'listening'` event, `server.address().port` gives the chosen port. There is no fixed port to collide with another local program.

The script then uses Node's HTTP client to make three requests. Expected output:

```text
GET /tickets/T-42 -> 200; body: {"id":"T-42","title":"Café access","status":"open"}
GET /health -> 204; body: (none)
GET /missing -> 404; body: {"error":"not found"}
```

It closes the server in `finally`, even when a client request fails, because a listening server keeps the process alive. `server.close()` stops new connections, closes idle ones and calls back once active requests have finished.

## 22.4 On the wire, HEAD and 204 still matter

A `GET /tickets/T-42` response carries JSON and a `Content-Length` measured in **UTF-8 bytes**. The accented letter in `Café` makes byte length different from JavaScript string length. `HEAD /tickets/T-42` reports the **same representation metadata** but sends no body bytes. `GET /health` returns a bodyless `204`, with no `Content-Length` or `Content-Type`.

You can confirm this over real connections with the tests:

```sh
npm test
```

Every response must be ended. If you forget `end()`, the client keeps waiting even though the status was set.

## 22.5 What this small server cannot do yet

The server ignores request bodies and has no URL parsing, authentication, TLS or storage. Errors are the sharpest gap: Node.js does not turn an exception in your listener into a `500`. A `throw` there, or a rejected Promise from an `async` listener, crashes the whole process unless something handles it. The upcoming chapters fill these gaps one at a time.

Try [the lab](./lab.md): connect a server's request listener to Chapter 21's response planner. Complete [starter.js](./starter.js) independently, then compare your reasoning with [the explained solution](./solution.md).

**Recap:** `createServer()` makes the server; `listen()` starts it; the request listener connects parsed request fields to the response; `writeHead()` chooses status and headers; `end()` completes the reply; and `close()` releases the listening resource. The next chapter will parse URLs and add routes intentionally.

[Previous chapter](../21-http-requests-and-responses/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../23-url-parsing-and-routing/README.md)

## Further reading

- [HTTP API](https://nodejs.org/api/http.html): `createServer()`, `IncomingMessage` and `ServerResponse`
- [`server.close()`](https://nodejs.org/api/http.html#serverclosecallback): what happens to open connections
- [`server.listen()`](https://nodejs.org/api/net.html#serverlisten): hosts, ports and port `0`

[Verification record](../../docs/verification/22-a-native-http-server.md)

# 26. Sockets, keep-alive and network failure

Your support-desk service calls another HTTP service twice. The second request can reuse the connection opened by the first, or fail because the other side just closed it. How can you see which happened, and how do you avoid leaving a request stuck when a connection breaks?

In [Chapter 25](../25-calling-other-services-with-fetch/README.md), `fetch()` handled a small upstream JSON response. Here we look one level lower, at HTTP/1.1 connections through `node:http`. You can keep using `fetch()` in your application. The point is to see what happens underneath it.

## 26.1 A request is not a socket

A **socket** is one endpoint of a network connection. In our example, it carries an HTTP/1.1 request and its response over a TCP connection. TCP delivers an ordered stream of bytes, not separate HTTP messages. Node's HTTP parser interprets those bytes for us.

With **HTTP keep-alive**, a completed response can leave the underlying connection available for another request. This avoids opening a new TCP connection each time, but the next request is not guaranteed to get the old one.

Node's `http.Agent` manages outgoing HTTP connections for a destination. A free socket is one that has finished its request and is available for reuse. Since Node.js 19, the default global agent keeps connections alive and closes sockets idle for five seconds. The [example](./example.js) creates its own agent so that we control the limits:

```js
const agent = new Agent({ keepAlive: true, maxSockets: 1, maxFreeSockets: 1 });
```

`maxSockets: 1` allows one active socket per destination, not one for the whole application. Further requests to the same destination wait in a queue. `maxFreeSockets: 1` limits the idle sockets kept per destination.

`request.reusedSocket` tells us whether this request was sent on a socket that an earlier request had used.

Run the example in this directory:

```sh
npm start
```

Expected output:

```text
First: 200, reused socket: false
Second: 200, reused socket: true
TCP connections accepted: 1
Ticket T-42: Café access
```

The server received two HTTP requests over one TCP connection.

## 26.2 The other side may close the connection

Either peer can close a socket. A server may close idle sockets after its keep-alive timeout; it may also send `Connection: close` to say it will not keep this connection for another HTTP/1.1 request. The agent then opens a new socket for the next request.

There is a race: a client can try to reuse a socket just as the server closes it. The request then fails with `ECONNRESET`, even though both sides are healthy. This is a common cause of rare, puzzling errors between a service and its load balancer.

Two things help. Let the client drop idle sockets before the server does, so the client's idle timeout should be the shorter one. And retry once when the error occurs on a reused socket, but only if the operation is safe to repeat. A GET usually is. A POST that creates a ticket is not, unless the API can recognize the duplicate. This chapter's client does not retry.

HTTP keep-alive is about reusing a connection between HTTP requests. It is not the same as **TCP keepalive probes**, an operating-system feature that detects some broken idle connections.

## 26.3 Three ways a request can fail

Open the [probe client](./client.js). It makes one `GET /tickets/T-42` to a fixed loopback address, using an `Agent` supplied by the caller. A connection can fail before any response, break halfway through one, or take too long. `ProbeError` reports these as `network`, `incomplete` and `timeout`. The full list of its `kind` values is:

- `http`: the server answered with a status other than the expected `200`, such as `503`.
- `network`: the connection failed before response headers arrived, such as a refused connection.
- `incomplete`: the response started but the socket broke before its body finished.
- `timeout`: our request exceeded its overall wait budget.
- `too_large` or `invalid_data`: the received body exceeded the limit or was not valid UTF-8.

The **response** object emits `data` chunks and `end` when the body has been consumed. Before accepting an `end`, the probe checks `response.complete`. It also listens for `error` and `close` on the response. A close after a complete response is normal. A close during the body means that the data is incomplete.

As in the previous chapters, the body is collected only up to `maxBytes` and decoded once, after all bytes arrive.

## 26.4 An inactivity timeout is not a deadline

`request.setTimeout()` reports **socket inactivity**; its timeout event does not, by itself, cancel the request. A server that slowly sends a few bytes at a time might avoid an inactivity timeout while consuming a long total time.

Our example instead starts a timer when it starts the request. The timer covers waiting for a socket, waiting for response headers and reading the body. When it expires, the client rejects with `timeout` and calls `request.destroy()`.

A server has its own timeouts, and their names are easy to mix up:

| Setting | What it limits |
| --- | --- |
| `server.headersTimeout` | Receiving the complete request headers |
| `server.requestTimeout` | Receiving the complete request, body included |
| `server.timeout` | Socket inactivity; off by default |
| `server.keepAliveTimeout` | An idle connection after a response |

None of them limits how long your handler may work on a request.

## 26.5 Own and release idle connections

An agent keeps free sockets after a request has finished. `agent.destroy()` closes every socket it manages, including those in use. That is why [example.js](./example.js) calls it in `finally`, after awaiting both requests.

Run the [checker](./check.mjs):

```sh
npm test
```

It makes real HTTP/1.1 requests, including reused, refused, interrupted and stalled connections.

Do the [lab](./lab.md) from [starter.js](./starter.js), then compare your answer with the [explained solution](./solution.md).

**Recap:** several HTTP requests can share one TCP connection, and either side may close it between them. Give the whole request a deadline, check that the body is complete, and close the agent when you are done with it.

[Previous chapter](../25-calling-other-services-with-fetch/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../27-trust-boundaries-and-http-security/README.md)

## Further reading

- [Node.js HTTP: `http.Agent`](https://nodejs.org/api/http.html#class-httpagent): pooling, limits and `agent.destroy()`.
- [Node.js HTTP: `request.reusedSocket`](https://nodejs.org/api/http.html#requestreusedsocket): includes the keep-alive race and a retry example.
- [Node.js HTTP: `request.setTimeout()`](https://nodejs.org/api/http.html#requestsettimeouttimeout-callback): the inactivity timeout.
- [Node.js HTTP: `server.keepAliveTimeout`](https://nodejs.org/api/http.html#serverkeepalivetimeout): the server's side of idle connections.

[Verification record](../../docs/verification/26-sockets-keep-alive-and-network-failure.md)

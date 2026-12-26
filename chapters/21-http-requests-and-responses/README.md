# 21. HTTP requests and responses

A user asks for ticket `T-42`. The server must answer with the ticket **or explain why it cannot**. Before we write a Node.js HTTP server, how do the two sides agree on what a request means and what a response contains?

**HTTP (Hypertext Transfer Protocol)** gives clients and servers a shared set of message rules. An API does not have to serve a webpage. It can exchange ticket data as JSON. This chapter explains those messages first; Chapter 22 will turn the ideas into a listening server.

## 21.1 A request asks for an action on a resource

An HTTP/1.1 request might look like this:

```http
GET /tickets/T-42 HTTP/1.1
Host: example.test
Accept: application/json
```

`GET` is the **method**: the action requested. `/tickets/T-42` is the **target**: here, a path identifying a ticket. `HTTP/1.1` indicates the version used by this textual example. `Host` identifies the host addressed; `Accept` tells the server which response media types the client can accept. **Headers** are named fields that carry metadata about the message or request context. Header names are case-insensitive.

A request can also carry a body, such as JSON data for a new ticket. The method, target, headers and body have different jobs. Sending a JSON body does not change `GET` into `POST`.

Some common methods:

| Method | Typical intent | Key point |
| --- | --- | --- |
| `GET` | Read a resource | Defined as safe: it should not request a state-changing action. |
| `HEAD` | Ask for GET-like metadata | A response to HEAD has no response content. |
| `POST` | Submit data for processing | Often creates something, but its meaning is set by the resource. |
| `PUT` | Create or replace a target resource | Its intended effect is idempotent. |
| `DELETE` | Request removal of a resource | Its intended effect is idempotent; a repeat need not return the same status. |

**Safe** means the client is not asking for a state change; a server may still record logs. **Idempotent** means repeating the same request has the same *intended effect* on server state, not necessarily the same response bytes. Clients and proxies rely on these properties, for example to retry a request automatically, so your implementation has to honor them.

## 21.2 A response says what happened

The server might reply to the GET above with an HTTP/1.1 response like this:

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Content-Length: 52

{"id":"T-42","title":"Café access","status":"open"}
```

This illustration has a **status code** (`200`), headers, a blank line and a response body. `Content-Type` describes the body's representation. `Content-Length` counts its **bytes**, not JavaScript characters. Actual HTTP/1.1 messages use CRLF line endings; HTTP/2 and HTTP/3 use different on-the-wire framing, although the core method/status/header ideas still apply.

Common results are `200` (success with a representation), `201` (created), `204` (success without content), `400` (bad request), `401` (authentication required or failed), `403` (understood but refused), `404` (not found), `405` (method not supported for the target, with an `Allow` header), and `500` (server error). Clients, proxies and monitoring tools act on these codes without reading the body. The choice can be subtle: some APIs answer `404` instead of `403` so that a caller cannot learn that a private ticket exists.

Do not confuse **`Content-Type`** (what representation this body uses) with **`Accept`** (which response types a client says it accepts). Our exercise always returns JSON, whatever `Accept` says.

## 21.3 No body can mean two different things

`HEAD /tickets/T-42` asks for the metadata that a `GET` would produce but not its body. The response can carry the same `Content-Length` as GET: it describes the bytes **GET would have returned**, not bytes sent for HEAD.

A `204 No Content` response is different. The server is saying the operation succeeded **without any response content**. The HTTP standard forbids `Content-Length` on a 204 response. Our `/health` example returns 204 without `Content-Type` or `Content-Length`.

Chapter 13 introduced [UTF-8 byte counts](../13-buffers-bytes-and-text-encoding/README.md). A JavaScript string can contain one accented character that needs two UTF-8 bytes. Use `Buffer.byteLength(json, 'utf8')`, not `json.length`, when describing the size of that JSON representation.

## 21.4 Practice the contract before the socket

Open the runnable [example](./example.js), then execute it:

```sh
cd chapters/21-http-requests-and-responses
npm start
```

It calls [planTicketReply](./solution.js) with a method and path and prints a summary. The key expected lines are:

```text
GET /tickets/T-42 -> 200; Content-Length: 52; body bytes: 52
HEAD /tickets/T-42 -> 200; Content-Length: 52; body bytes: 0
GET /health -> 204; Content-Length: absent; body bytes: 0
POST /tickets/T-42 -> 405; Content-Length: 30; body bytes: 30
GET /tickets/unknown -> 404; Content-Length: 21; body bytes: 21
```

`planTicketReply()` is a pure function that returns `{ status, headers, body }`. There is no network yet: we decide what the response *should be* before learning how Node.js sends it. It recognizes two exact paths; Chapter 23 adds routing. We also set `Cache-Control: no-store`, so that no browser or proxy keeps a copy of ticket data.

What could go wrong? If you compute `Content-Length` from the empty HEAD body, you incorrectly claim the corresponding GET representation is zero bytes. If you attach it to a 204 response, you violate the standard. If you return 200 with `{"error":"not found"}`, callers must inspect content to discover an ordinary missing resource.

Try the independent [lab](./lab.md) before opening the [explained solution](./solution.md):

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
# Implement lab-answer.js, then:
CHECK_TARGET=./lab-answer.js npm test
npm test
```

**Recap:** the method states the intention, the target names the resource, and the status code reports the result. `Content-Length` counts bytes. `HEAD` sends the headers of a `GET` without its body, and `204` has no content at all. The next chapter sends these decisions over a real connection with `node:http`.

[Previous chapter](../20-memory-garbage-collection-and-lifecycle-basics/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../22-a-native-http-server/README.md)

## Further reading

- [RFC 9110, HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html): the authority on methods (§9), content metadata (§8) and status codes (§15)
- [MDN: HTTP messages](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Messages): a gentler tour of the message format

[Verification record](../../docs/verification/21-http-requests-and-responses.md)

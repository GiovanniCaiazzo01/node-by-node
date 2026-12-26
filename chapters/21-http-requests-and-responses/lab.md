# Lab — Plan a correct HTTP response

Implement `planTicketReply(request)` in your own copy of [starter.js](./starter.js). It **returns a response description**; it does not open a listening socket. The next chapter will connect such a plan to `node:http`. Work from the contract below before reading [the solution](./solution.md).

## Inputs

The caller supplies `{ method, path }`. Both must be nonempty strings. Invalid shapes throw `TypeError` **before** producing a response. Treat the strings as already extracted from an HTTP request; do not parse URLs or bodies yet. Method names are case-sensitive. For this one exercise, there are exactly two known paths: `/tickets/T-42` and `/health`. The only ticket is `{ id: 'T-42', title: 'Café access', status: 'open' }`. No database or authentication is involved.

## Returned response plan

Return `{ status, headers, body }`, where `status` is a number, `headers` is a fresh object of header-name to **string** values, and `body` is a string. All nonempty bodies must be JSON created with `JSON.stringify()`. Every response has `'Cache-Control': 'no-store'`.

1. `GET /tickets/T-42` returns **200** and the ticket JSON.
2. `HEAD /tickets/T-42` returns **200**, the same headers as GET, and an empty body.
3. `GET` or `HEAD /health` returns **204**, an empty body, and **neither** `Content-Type` nor `Content-Length`.
4. Any other path returns **404** with JSON `{ "error": "not found" }` for methods other than HEAD. HEAD gets the same 404 headers as GET but no body.
5. For a *known* path, any method other than uppercase `GET` or `HEAD` returns **405** with JSON `{ "error": "method not allowed" }` and header `Allow: GET, HEAD`. Do not silently uppercase the method.
6. Every JSON response has `Content-Type: application/json; charset=utf-8` and `Content-Length` equal to the **UTF-8 byte length** of the JSON representation, written as a decimal string. For HEAD, that number describes what GET would have sent, even though HEAD sends no body.

Do not add extra headers, dates, a real server, URL decoding, authentication or storage.

## Run and check

From this directory:

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
# Edit lab-answer.js, then:
CHECK_TARGET=./lab-answer.js npm test
npm test  # checks the reference implementation
```

The starter fails most tests until you complete it. Afterward, compare your answer with [the explained solution](./solution.md).

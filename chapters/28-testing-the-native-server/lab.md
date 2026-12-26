# Lab — Write a test that rejects a believable bug

You have a working implementation from Chapter 27. Your job is to improve the test suite, not the server. Start with [starter.test.mjs](./starter.test.mjs). It currently checks only status `200` and the presence of a ticket ID, so an intentionally broken server also passes.

## Requirements

Write tests using `node:test`, `node:assert/strict`, and the supplied [test helpers](./test-helpers.mjs). Each test should start and close its own loopback server with `withServer(createSecurityServer, callback)`. Do not copy or import [solution.test.mjs](./solution.test.mjs) into your starter; do not edit `broken-server.mjs`, `check.mjs` or the Chapter 27 server.

Your suite should assert the following observable HTTP behavior:

- `GET /tickets` returns status `200`, the expected JSON array (including the accented title), correct JSON Content-Type and a UTF-8 byte length matching the received body.
- `HEAD /tickets` returns the same `Content-Length` as GET but no response-body bytes.
- A trusted Origin receives `Access-Control-Allow-Origin: https://desk.example`; a deceptive origin such as `https://desk.example.evil.test` receives the public `200` **without** that header.
- A valid OPTIONS preflight returns `204` with no body/Content-Length; an unsupported proposed method returns `403`.
- An unknown route returns `404`, and `POST /tickets` returns `405` with `Allow: GET, HEAD, OPTIONS`.

For extra practice, use `sendRaw()` to check that repeated `Origin` fields return `400` and an overlarge header returns `431`.

## Run the positive and negative checks

```sh
node --check starter.test.mjs
npm run test:starter
node check.mjs ./starter.test.mjs
```

The standalone test command should pass against the real server. The checker should also pass: it reruns your tests against `broken-server.mjs` and requires at least one of your assertions to fail. The initial starter meets only the first condition, so the checker rejects it.

If a test fails unexpectedly, read the assertion's expected and actual values. Do not weaken it merely to get a green line. A good test reports what broke. Each test must finish and release its listening port even if an assertion throws.

Finally, run `npm run experiment` twice. Record the Node version, platform, failure count, p50, p95 and attempts per second. Are the two runs identical? Does changing the number of requests in flight change what a single request experiences?

Only after trying the lab, compare your work with the [explained solution](./solution.md). Explain what the mutation check shows, and what it cannot show.

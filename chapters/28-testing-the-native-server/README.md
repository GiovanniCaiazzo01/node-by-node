# 28. Testing the native server

A test can turn green even when a server is wrong. Imagine checking only that `GET /tickets` returns `200`. A server that returns `200` for *every* route would pass. How can we test the behavior we actually need, including failures, and know whether our tests can spot a regression?

In this chapter we test the server from [Chapter 27](../27-trust-boundaries-and-http-security/README.md) with Node.js's built-in test runner. Then we run a small timing experiment, which answers a different question.

## 28.1 From an expectation to an assertion

A **test** performs an action and checks the result. An **assertion** is one such check: it fails when the result does not match the expectation. Node.js provides `node:test` for running tests and `node:assert/strict` for assertions.

This is useful, but incomplete:

```js
const reply = await send(port);
assert.equal(reply.status, 200);
```

The status is only one part of the response. The JSON may be wrong, the byte length incorrect, or a CORS header may admit the wrong origin. Tests should check everything the client relies on, including what happens with wrong methods, missing paths and untrusted origins.

## 28.2 Test a real HTTP exchange

A **unit test** usually exercises a function without a network connection. Our **integration tests** start the server and exchange real HTTP/1.1 messages over a loopback socket.

Open [test-helpers.mjs](./test-helpers.mjs). `withServer(createSecurityServer, run)` creates a new server, binds `127.0.0.1` on port `0`, runs the callback, and closes the server in `finally`. Port `0` lets the operating system choose an unused port. Each test gets its own server, so tests cannot affect one another through shared state.

The helper also calls `server.closeAllConnections()`. Otherwise a failed assertion could leave a socket open and `server.close()` would wait for it. A live service should let active requests finish instead.

`send()` uses `node:http` to collect response bytes and checks that the response finished. It gives up after two seconds of socket inactivity. `sendRaw()` writes to a TCP socket directly, for requests that an HTTP client library would not send as written.

In [solution.test.mjs](./solution.test.mjs), a successful `GET /tickets` checks the status, parsed JSON, `Content-Type`, and `Content-Length`. It compares the header with the received Buffer's `.length`, which counts bytes, not characters. A `HEAD` test compares metadata with GET and expects zero body bytes. Other tests cover the CORS decisions and the rejection of oversized headers.

If any assertion fails, `node --test` exits with a nonzero code, which is what a CI job looks at.

## 28.3 A passing test suite may still be too weak

[starter.test.mjs](./starter.test.mjs) starts with one real test. It passes against Chapter 27's server. It also passes against [broken-server.mjs](./broken-server.mjs), which returns the expected ticket for GET but incorrectly accepts other paths and reflects arbitrary Origin values.

That broken version is a **mutation**: a known change to behavior that a useful test should notice. [check.mjs](./check.mjs) runs a candidate suite twice in **separate Node.js test-runner processes**:

1. The suite must pass against the real server.
2. The suite must fail at least one test against the broken server.

Passing both checks shows that the suite detects this one broken server. Other bugs may still get through.

## 28.4 Run the example and the tests

This chapter depends on the adjacent Chapter 27 `solution.js`. Work from a full checkout of the repository, then change into this directory:

```sh
npm start
npm run test:starter
node check.mjs ./starter.test.mjs
npm run test:reference
npm test
```

`npm start` makes three real requests and reports `GET /tickets: 200`, `HEAD /tickets: 200` with **zero** body bytes, and `GET /missing: 404`. `npm run test:starter` passes, but `node check.mjs ./starter.test.mjs` **must fail** until you add useful assertions. `npm run test:reference` runs the explained reference suite directly. `npm test` verifies that the reference passes on the real server and rejects the broken fixture. In the [lab](./lab.md) you improve the tests, not the server. Try it before reading the [explained solution](./solution.md).

## 28.5 Our first small load experiment

Tests ask whether a response is correct. A **load experiment** asks what happens when requests arrive at a particular rate, or with a particular number in flight.

[load.mjs](./load.mjs) creates one loopback server, sends five warm-up requests, and then measures two small sets of 40 requests: first with one request in flight, then with up to four. `AbortSignal.timeout(2_000)` bounds each request.

We time each request through the complete JSON response, using `performance.now()`. The script reports two percentiles. **p50** is the median: half of the requests were at least this fast. **p95** is the duration that 95% of requests did not exceed. To find it, sort the durations and take the element at position `ceil(0.95 × count)`, counting from one. With 40 requests that is the 38th, so two slow requests are enough to hide above p95.

Failed requests are included in the durations, so read the failure count alongside the percentiles.

```sh
npm run experiment
```

Your numbers will differ on every run. Do not read them as the server's capacity. The sample is tiny, the client and the server share one process and one event loop, and the one-request run always goes first, so it warms up the code for the second. [Chapter 67](../67-performance-experiments-and-baselines/README.md) returns to this with controlled, repeated runs.

**Recap:** assert on everything the client relies on, and include the requests that should fail. Give each test its own server. Then break the server on purpose and check that your tests notice.

[Previous chapter](../27-trust-boundaries-and-http-security/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../29-postgresql-in-a-disposable-local-environment/README.md)

## Further reading

- [Node.js test runner](https://nodejs.org/api/test.html): `node:test` and `node --test`.
- [Node.js assert](https://nodejs.org/api/assert.html#strict-assertion-mode): strict assertion mode.
- [Node.js HTTP: `server.closeAllConnections()`](https://nodejs.org/api/http.html#servercloseallconnections): how it differs from `server.close()`.
- [Node.js performance APIs](https://nodejs.org/api/perf_hooks.html#performancenow): `performance.now()`.

[Verification record](../../docs/verification/28-testing-the-native-server.md)

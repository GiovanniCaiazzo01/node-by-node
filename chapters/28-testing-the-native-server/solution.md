# Explained solution — Test the contract, then test the tests

See [solution.test.mjs](./solution.test.mjs) for the runnable reference suite and [test-helpers.mjs](./test-helpers.mjs) for the shared loopback fixture. The server under test is [Chapter 27's solution](../27-trust-boundaries-and-http-security/solution.js).

## 1. Check the bytes the client receives

A response's status is a useful start, but it does not say whether the JSON or headers are right. We use `JSON.parse()` and `assert.deepEqual()` to check the complete ticket array. `assert.equal(Number(headers['content-length']), body.length)` compares byte counts because `body` is a Buffer. The accented word `Café` helps expose accidental character-counting mistakes.

For HEAD we send GET first, then HEAD to the same isolated server. We compare the two Content-Length values while asserting that HEAD has zero received body bytes. This checks what crosses the network, not just a helper function's return value.

## 2. Test the requests that should fail

A missing path should return `404` with the correct error object, not a convenient `200`. An unsupported method should return `405` and its Allow header. These assertions catch the `broken-server.mjs` fixture, which unconditionally returns a successful ticket.

The Origin test is especially important: the untrusted request still receives the public JSON, but it must not receive `Access-Control-Allow-Origin`. Checking only the HTTP status cannot detect this mistake.

The preflight checks compare the permitted GET preflight (`204`, narrow headers, no body) with a proposed DELETE request (`403`). `sendRaw()` also checks malformed header cases that an ordinary client may normalize before sending.

## 3. Make tests independent and clean up after failures

Every reference test calls `withServer`. It starts a fresh server on loopback port `0` and closes it in `finally`. The last test intentionally throws inside the callback, catches that error with `assert.rejects()`, and then confirms `server.listening === false`. The thrown error is expected, so the test itself passes.

## 4. Check that the assertions can detect a bug

Run:

```sh
npm run test:reference
npm test
node check.mjs ./starter.test.mjs
```

The first command runs the reference suite against the real server. The second runs the same suite twice, once against the real server and once against the deliberately broken fixture, and confirms that the broken run fails. The final command should exit nonzero with the unfinished starter, because a single GET check cannot distinguish those servers.

This is a tiny example of **mutation testing**: a suite that passes against both implementations needs more useful assertions. Mutation-testing tools automate the idea by generating many small changes and reporting the ones no test notices.

## 5. Interpret the timing experiment carefully

`load.mjs` measures a fixed number of local fetch attempts with one and four workers. Each worker requests a new item only after it finishes the previous one, which bounds the number in flight. Timing ends after the response JSON is decoded. The sorted sample produces nearest-rank p50 and p95; total elapsed time gives attempted requests per second. Failures are reported separately.

With four requests in flight, each request usually takes longer, because all four compete for the same event loop. Throughput may improve a little, or not at all. Check what your run shows. Order, warm-up and connection reuse also affect the numbers, so do not conclude that four workers are always better.

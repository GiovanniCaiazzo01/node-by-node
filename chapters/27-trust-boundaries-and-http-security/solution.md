# Explained solution — A boundary at each layer

The runnable reference is [solution.js](./solution.js). It exports `createSecurityServer()` and the constant `TRUSTED_ORIGIN`.

## 1. Let the HTTP parser enforce the header limit

Pass the header-size and timeout options to `createServer()` before accepting connections. Oversized request headers may never create a `request` event, so adding a length check inside a route handler is too late. We leave Node's default `clientError` handling in place. A raw HTTP test can observe a `431` without calling any route code.

## 2. Treat Origin as a value to compare, not a credential

`singleHeader(request, name)` walks `rawHeaders` in name/value pairs. This catches duplicates that the merged `request.headers` could hide. We return `400` for duplicates of the three fields this example uses to decide browser access. Then we compare the Origin exactly to `https://desk.example`: no subdomain matching, no reflection, and no special acceptance of `null`.

A normal `GET` with a different Origin still gets JSON. Its response simply lacks `Access-Control-Allow-Origin`. A browser then blocks the script from reading it, while `curl`, Node.js `fetch()` and other clients read it freely.

## 3. Handle preflight separately

A preflight describes a proposed request, not a resource operation. The solution checks `OPTIONS /tickets` before GET and HEAD. It requires the trusted Origin and `Access-Control-Request-Method: GET`; it splits any comma-separated requested-header list, trims each name and checks it against the single allowed `x-client-label` token. It does not reflect an arbitrary requested method or header.

A matching preflight returns `204` and exact Access-Control-Allow-* fields. `respond()` has a special 204 branch so it never sends JSON or Content-Length for that response. The `Vary` fields describe exactly which request headers can change the preflight result. A denied preflight receives a JSON error with no CORS permission. CORS does not require the `403`; leaving out the permission headers would be enough. An explicit status is easier to debug.

## 4. Apply representation headers on all routes

`respond()` centralizes response metadata. For JSON responses, it serializes once, uses `Buffer.byteLength()` and omits only the body on HEAD. Every application response gets `no-store`, `nosniff` and the simple CSP. `Vary: Origin` is present even when the allowed-origin field is absent. Node's own malformed-header 431 response is generated outside this helper and does not contain these headers.

## Verification

Run the example and reference checker:

```sh
npm start
npm test
```

Then run the checker against your starter, if implemented:

```sh
node check.mjs ./starter.js
```

The timeout test only reads the configured values. It does not hold a slow connection open to see them fire.

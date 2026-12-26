# Solution — A small authenticated ticket receipt

Try [the lab](./lab.md) before opening [the implementation](./solution.js).

Start with input validation. A secret that is a JavaScript string may be ambiguous about encoding and strength, so the contract requires at least **32 bytes in a Buffer**. The `now` and `ttlMs` guards avoid invalid times and unsafe-integer arithmetic. `createHmac()` itself would accept a much weaker key without complaint.

Issuance uses `randomBytes(16)` for a fresh nonce. It serializes only the four agreed fields, encodes the JSON bytes to base64url, and calls:

```js
createHmac('sha256', key)
  .update('support-receipt.v1.')
  .update(body)
  .digest('base64url');
```

The complete file gets raw MAC bytes from `digest()` and then encodes them. This produces the same tag as asking `digest('base64url')` directly. The prefix separates this teaching format from other kinds of signed messages.

Verification takes **untrusted text**. Limit its length and require exactly two parts before allocating or decoding payload bytes. Node's base64 decoder accepts some alternate spellings, so the helper checks the alphabet and compares each decoded value re-encoded in canonical base64url form. The tag must decode to **32 bytes**. Compute the expected MAC over the encoded body as received; compare with `timingSafeEqual()` only after checking lengths. `timingSafeEqual()` throws when lengths differ.

After a matching tag, parse JSON and check that all expected fields have the right type and value. Return `null` for an invalid receipt instead of partially trusting one of its claims. The expiry rule is `now < exp`, so the exact deadline is rejected. `verifyReceipt()` returns a fresh object with just the ticket ID and expiry; the nonce makes two receipts for the same ticket differ, but nothing here stops one from being used twice.

Use the tests to explore what this mechanism does **not** guarantee. A valid receipt can be copied and replayed, a leaked key allows forgery, and the payload is readable. An API must still enforce ticket ownership and must decide how it manages and rotates keys. If a requirement demands secrecy, use an authenticated encryption design instead of HMAC by itself.

```sh
npm test
node check.mjs ./solution.js
```

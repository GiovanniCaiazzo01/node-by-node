# Lab — Authenticate a ticket receipt, not just its checksum

A support-desk process issues a receipt for a ticket. Another process holding the same secret should accept an unmodified, unexpired receipt and reject altered data. Write two exports in a copy of [starter.js](./starter.js). Do not read the [solution](./solution.md) until you have a working attempt.

## Required contract

`issueReceipt(ticketId, key, { now = Date.now(), ttlMs = 60_000 } = {})` returns a text token. `verifyReceipt(token, key, { now = Date.now() } = {})` returns `{ ticketId, expiresAt }` on success and `null` for an invalid, forged, malformed or expired token.

The shared `key` must be a Buffer with **at least 32 bytes**. A key that is too short or not a Buffer throws `TypeError` in both functions. A ticket ID must be a positive safe integer; invalid IDs throw `TypeError` during issuance. `now` must be a nonnegative safe integer in milliseconds. `ttlMs` must be an integer in `1..3_600_000` milliseconds, and `now + ttlMs` must remain a safe integer; invalid time inputs throw `RangeError`. Do not treat caller programming errors as an untrusted-token failure.

Encode exactly one JSON payload with keys `v`, `id`, `exp`, `n`. Set `v: 1`, `id: ticketId`, `exp: now + ttlMs`, and `n` to **16 securely random bytes encoded as base64url**. Encode the whole payload with UTF-8 then base64url. Sign the **encoded payload text** with HMAC-SHA-256 using the key and the fixed prefix `support-receipt.v1.`. The token is `body.tag`, with each part in unpadded base64url.

The verifier rejects strings longer than 512 characters, tokens with missing/extra parts, invalid or noncanonical base64url, signatures not exactly 32 bytes, mismatching signatures, malformed JSON, unknown/extra payload fields, invalid claim values, and expired receipts (`now >= exp`). Validate payload fields **only after** authenticating the exact encoded body. Compare equal-length MAC bytes with `timingSafeEqual()`.

Do not log a key or token. Use only Node.js built-ins and no network access. Ticket ownership, replay prevention and key rotation are out of scope.

## Run and inspect

```sh
cd chapters/16-cryptography-for-applications
test -e lab-answer.js || cp starter.js lab-answer.js
# Edit lab-answer.js
node check.mjs ./lab-answer.js
npm test                          # reference implementation
```

Try changing one byte in the body or signature. Predict why the original tag no longer matches. Then predict why a valid receipt from ten seconds ago might still be rejected if the verification clock is later than `exp`.

**Passing** means all 12 checks pass, including negative cases.

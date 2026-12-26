# 16. Cryptography for applications

A support-desk service may send someone a short ticket receipt. The receiver needs to know two things: **did we create this receipt, and has anyone changed it?** A checksum can detect accidental changes. It cannot prove who created the data. For that, we need a secret and a different tool.

This chapter separates five jobs that are easy to confuse: secure randomness, hashing, **message authentication**, encryption and password hashing. Our runnable lab focuses on a small, **signed but readable receipt**, not a login system. We build on [Buffers](../13-buffers-bytes-and-text-encoding/README.md) and [time-dependent cancellation](../10-cancellation-and-bounded-concurrency/README.md).

## 16.1 Choose the tool for the job

A **cryptographic hash** turns input bytes into a fixed-length digest. Changing even one byte produces a completely different digest. Anyone who knows the input can calculate the same hash; it does not prove that the message came from your service. Node.js offers `createHash()` for this job.

```js
import { createHash } from 'node:crypto';
const fingerprint = createHash('sha256').update('ticket-42').digest('hex');
console.log(fingerprint.length); // 64 hexadecimal digits = 32 bytes
```

**Secure randomness** helps generate values that others cannot feasibly guess. Use `randomBytes()` for an unpredictable secret or a token nonce (a random value used for one issuance). Never use `Math.random()` for this: its output is predictable.

```js
import { randomBytes } from 'node:crypto';
const key = randomBytes(32); // Keep this secret; do not print or commit it.
```

A **hash-based message authentication code (HMAC)** combines the message with a secret key to produce a tag. Someone without the key should not be able to create a valid tag for a changed message. We use HMAC-SHA-256. Unlike encryption, HMAC **does not hide** the message. Unlike a public-key signature, the verifier also holds the secret key.

A **password hash** serves a different purpose. User passwords are usually guessable, so hashing them once with SHA-256 is not sufficient. A password-hashing function is slow and memory-hungry on purpose, and uses a unique random salt per password. Node.js has [`scrypt()`](https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback) and, since 24.7, [`argon2()`](https://nodejs.org/api/crypto.html#cryptoargon2algorithm-parameters-callback). Use the asynchronous forms in a server, and limit how many run at once, because each call costs real CPU and memory.

**Authenticated encryption** (for example, AES-GCM) protects both confidentiality and integrity. It needs a key and a correctly managed initialization vector (IV). In particular, reusing an IV with the same key in GCM breaks important security guarantees. Node.js exposes `createCipheriv()`, `createDecipheriv()`, `getAuthTag()` and `setAuthTag()`; decryption must verify the tag before you trust any output.

## 16.2 A receipt can be readable and still authentic

We invent a small format:

```text
base64url(JSON payload) . base64url(HMAC-SHA-256 tag)
```

The JSON payload contains version `v`, ticket number `id`, expiry time `exp` (milliseconds since Unix epoch), and a 16-byte random nonce `n`. The `base64url` encoding carries bytes using URL-safe text **without encryption**. Anyone holding the receipt can decode the JSON. The dot is just our separator. The idea resembles a JSON Web Token (JWT) signed with HS256, but the format is our own and no JWT library will read it.

The issuer signs the exact encoded payload. The verifier checks that the token is bounded (512 characters), correctly encoded, has exactly two parts, and contains a 32-byte tag. It recomputes the tag with the secret key and compares equal-length byte arrays using `timingSafeEqual()`. Only **after** a valid tag does it parse and validate the JSON claims.

```js
const expected = createHmac('sha256', secret)
  .update('support-receipt.v1.').update(encodedPayload).digest();
// Check actual tag length before calling timingSafeEqual(actual, expected).
```

The prefix `support-receipt.v1.` gives this message format its own signing context. A tag made for some other kind of message cannot be passed off as a receipt.

An ordinary `===` comparison can stop at the first difference, so its duration may leak how much of a guessed tag was right. `timingSafeEqual()` avoids that for the comparison itself, though not for the code around it. We return `null` for malformed, altered, unknown or expired receipts rather than revealing a detailed public failure reason. A bad key or clock value is a programmer error, so it throws.

We set a maximum receipt lifetime of one hour for this exercise. A verifier checks `now < exp`; at the expiration instant the receipt is rejected. Both functions accept an explicit `now` option so tests can use a controlled clock rather than sleep. If the issuer and verifier run on different machines, their clocks must agree closely enough for the expiry to mean anything.

Run [the complete example](./example.js):

```sh
cd chapters/16-cryptography-for-applications
npm start
```

Expected output:

```text
Hash is 64 hex digits: true
Valid receipt: true
Expired receipt: true
Tampering rejected: true
```

The example creates a fresh key in memory, tests one receipt, and prints only booleans. A real service must load a persistent key: one created at every start cannot validate receipts issued before the restart.

## 16.3 What a correct HMAC does not solve

A valid tag proves that the payload matches a key held by the issuer and verifier. It **does not** prove who is currently presenting it, whether they own ticket 42, or whether the receipt was already used. Someone who steals a valid receipt can replay it before expiry. A stolen signing key allows forging new receipts. Expiry is not revocation either: until it expires, the only way to cancel a receipt here is to change the key, which cancels all of them.

HMAC does not make data private, so do not put private notes, passwords, or email addresses in this readable payload. Keep signing keys in a secret manager, out of source control and out of logs. For real access tokens, use a maintained library and a standard protocol rather than this format.

**Practice:** implement `issueReceipt()` and `verifyReceipt()` following [the lab](./lab.md). The starter is [starter.js](./starter.js); compare with the [explained solution](./solution.md) after trying it. The checker includes tampering, malformed data, expiry boundaries and weak-key rejection.

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
# Implement the two exports, then:
node check.mjs ./lab-answer.js
npm test
node check.mjs ./solution.js
```

**Recap:**

| Need | Tool |
| --- | --- |
| Fingerprint data | SHA-256 |
| Unguessable value | `randomBytes()` |
| Prove a shared-key holder made this | HMAC |
| Hide data and detect tampering | AES-GCM with a unique IV |
| Store a password | `scrypt()` or `argon2()` |

[Previous chapter](../15-streams-and-backpressure/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../17-v8-libuv-and-the-native-worker-pool/README.md)

## Further reading

- [Crypto API](https://nodejs.org/api/crypto.html): hashes, HMAC, `scrypt()`, ciphers and `timingSafeEqual()`
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html): current algorithm and work-factor recommendations
- [RFC 2104](https://www.rfc-editor.org/rfc/rfc2104.html): the HMAC construction

[Verification record](../../docs/verification/16-cryptography-for-applications.md)

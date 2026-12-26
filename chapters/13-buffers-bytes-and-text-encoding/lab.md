# Lab — Put a byte limit on a support-desk note

A note like `€🔧` has a different JavaScript string length from its UTF-8 byte length. Build a tiny encoder and decoder that agree on **exactly which bytes belong to one note**, and reject frames that violate the agreement.

Copy [starter.js](./starter.js) to `lab-answer.js`. Export these two functions:

```js
export function encodeNote(note) { /* return a Buffer */ }
export function decodeNote(frame) { /* return a string */ }
```

## The contract

- Use only built-in Node.js APIs; no filesystem, network or dependencies.
- An encoded note is one **non-blank JavaScript string**. Blank means `note.trim().length === 0`. Throw `TypeError` for a non-string or blank note.
- Encode with UTF-8. The resulting note must be between **1 and 64 bytes** inclusive. Throw `RangeError` when it exceeds 64 bytes. Keep the note's original whitespace when it is otherwise valid.
- Return a new `Buffer`: the first two bytes contain the **unsigned 16-bit big-endian length** of the payload, followed by those exact payload bytes. Do not use `Buffer.allocUnsafe()` here.
- `decodeNote()` accepts a `Buffer` only; otherwise throw `TypeError`. Reject a missing/incomplete length header, a zero or greater-than-64 byte count, a truncated body, or trailing bytes with `RangeError`. This function reads **one complete frame**, not multiple frames or a live stream.
- Reject malformed UTF-8 with `TypeError`, rather than silently replacing invalid bytes. Preserve a valid UTF-8 byte-order mark at the beginning if present. Reject decoded whitespace-only notes with `TypeError`.
- Neither function should mutate a Buffer passed to it. All validation should happen before exposing the decoded text as a valid note.

For example, encoding `'ok'` should produce bytes `00 02 6f 6b`. Encoding `'€🔧'` should produce `00 07 e2 82 ac f0 9f 94 a7` because the payload has 7 bytes, not 3.

Hints: `Buffer.from(note, 'utf8')`, `Buffer.alloc(size)`, `writeUInt16BE`, `readUInt16BE`, `buffer.copy`, `buffer.subarray`, and `new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })` can help.

## Run and reflect

```sh
cd chapters/13-buffers-bytes-and-text-encoding
test -e lab-answer.js || cp starter.js lab-answer.js
# Edit lab-answer.js with your implementation.
node check.mjs ./lab-answer.js
npm test   # compares against the reference implementation
```

The checker covers normal text, UTF-8 boundaries, byte limits, invalid frame lengths and malformed UTF-8. It fails until you replace the starter's TODOs.

Afterward, read [solution.md](./solution.md) and [solution.js](./solution.js). Why is checking `note.length <= 64` insufficient? Why must a receiver check *actual* bytes after reading the header, even when the header claims a short payload? What would need to change if frames arrived in arbitrary stream chunks?

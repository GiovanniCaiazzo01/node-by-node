# Explained solution — Count and validate the bytes

The [reference implementation](./solution.js) separates **encoding** (from text to bytes) from **decoding** (from a complete frame back to text). The format is a two-byte length prefix followed by at most 64 UTF-8 bytes.

## Encoding: validate text, then measure its bytes

First reject values that are not strings or contain only whitespace.

```js
const payload = Buffer.from(note, 'utf8');
if (payload.length > MAX_NOTE_BYTES) throw new RangeError('Too many bytes');
```

This check runs **after UTF-8 encoding**. `'🔧'.length` is 2, but its encoded payload occupies 4 bytes. Testing the string's `.length` would allow payloads larger than the agreed budget.

The solution allocates exactly `2 + payload.length` zero-filled bytes. `writeUInt16BE(payload.length, 0)` stores the 16-bit length at the start. `payload.copy(frame, 2)` fills the remaining region. The length is guaranteed to fit in two bytes because it cannot exceed 64. Allocation uses `Buffer.alloc` so no uninitialized data can escape through a mistake in field copying.

## Decoding: verify the boundary before parsing text

The receiver first checks that its argument is a Buffer and contains at least a two-byte header. It then reads the declared size and requires:

```js
byteCount >= 1 && byteCount <= 64 && frame.length === 2 + byteCount
```

These checks distinguish an incomplete message from one with **unexpected extra bytes**. Both are rejected. A caller assembling frames from a real network would need its own bounded incremental parser, rather than treating each arriving chunk as one complete message.

The remaining `frame.subarray(2)` is a view into the original bytes. The decoder does not modify it. `TextDecoder` with `{ fatal: true }` rejects invalid UTF-8 instead of converting incorrect bytes to the replacement symbol. `{ ignoreBOM: true }` preserves a leading byte-order mark if the caller used one. A final blank-note check applies the same content rule that the encoder uses.

Notice the order: validate **byte count and exact frame length first**, then decode, then validate the resulting note. Even correct UTF-8 does not prove the message came from an authorized user or belongs to a known ticket. Those are separate application checks.

## Failure cases and alternatives

Try replacing the byte-limit check with `note.length > 64`: the [checker](./check.mjs) should reject the implementation on emoji-heavy notes. Try decoding with `frame.subarray(2).toString('utf8')`: malformed bytes will quietly become replacement characters instead of triggering the expected error. Try ignoring trailing bytes: concatenated frames will be accepted incorrectly.

For a complete, small piece of text, the Buffer APIs are convenient. If you receive **several arbitrary byte chunks**, `StringDecoder` can carry incomplete UTF-8 sequences across chunks. It does *not* tell you where one framed message ends; framing and decoding solve different problems. The [streams chapter](../15-streams-and-backpressure/README.md) handles incremental reading, limits and backpressure.

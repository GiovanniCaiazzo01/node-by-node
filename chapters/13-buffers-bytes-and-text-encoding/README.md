# 13. Buffers, bytes and text encoding

A support-desk note looks short in JavaScript, but a service may need to send it as bytes. What if the note contains `€` or `🔧`? A limit of 64 **characters** is not a limit of 64 **bytes**. And if bytes arrive in pieces, one piece may stop halfway through a character.

This chapter answers one question: **how do we turn text into bounded bytes and back without misreading its boundaries?** We will inspect UTF-8, use Node.js `Buffer`, and practice with a small binary format invented for this chapter.

It builds on [the Promise lesson](../07-promises-and-async-await/README.md), [file I/O](../12-reading-and-writing-files/README.md) and the idea of [bounded resources](../10-cancellation-and-bounded-concurrency/README.md).

## 13.1 A string's length is not its encoded size

A **byte** holds an integer from 0 to 255. **UTF-8** is an encoding that represents Unicode text using one to four bytes per Unicode code point. JavaScript's `string.length` instead counts **UTF-16 code units**. Many everyday letters use one code unit, but some symbols use two. Neither number is a reliable UTF-8 byte count.

```js
import { Buffer } from 'node:buffer';

console.log('A'.length);                      // 1
console.log(Buffer.byteLength('A', 'utf8'));  // 1
console.log('€'.length);                      // 1
console.log(Buffer.byteLength('€', 'utf8'));  // 3
console.log('🔧'.length);                     // 2
console.log(Buffer.byteLength('🔧', 'utf8')); // 4
```

If an API or a file format gives you a byte limit, check the bytes **after encoding**. Counting Unicode characters is a different requirement. A visible symbol may even contain several Unicode code points, so there is no single convenient definition of a user-perceived “character” that solves byte accounting.

## 13.2 `Buffer` holds bytes, not characters

A **Buffer** is a fixed-length sequence of bytes. It extends JavaScript's `Uint8Array`. `Buffer.from(text, 'utf8')` encodes a string into a new Buffer; `buffer.toString('utf8')` decodes bytes into a string. Hexadecimal (`hex`) is a way to display each byte as two digits.

```js
const bytes = Buffer.from('€', 'utf8');
console.log(bytes.length);         // 3
console.log(bytes.toString('hex')); // e282ac
console.log(bytes.toString('utf8')); // €
```

`Buffer.alloc(4)` gives you **four zero-filled bytes**. `Buffer.allocUnsafe(4)` may contain old, uninitialized memory until *every* byte is overwritten. If you send or log it too early, you can leak whatever was in that memory before. We use `Buffer.alloc()` for the small frame in this lab.

Another detail matters when working with bytes: `buffer.subarray(start, end)` creates a **view of the same underlying bytes**, not an independent copy. Changing that view changes its parent. Use `Buffer.from(existingBuffer)` when you need a copy.

## 13.3 What happens when a piece cuts through UTF-8?

The three bytes for `€` are `e2 82 ac`. If you decode `e2` alone, it is incomplete. Decoding the remaining `82 ac` separately does not repair the first result: `Buffer.toString('utf8')` replaces invalid sequences with `�` (Unicode `U+FFFD`).

```js
import { StringDecoder } from 'node:string_decoder';

const euro = Buffer.from('€', 'utf8');
const first = euro.subarray(0, 1);
const rest = euro.subarray(1);
const wrong = first.toString('utf8') + rest.toString('utf8');

const decoder = new StringDecoder('utf8');
const right = decoder.write(first) + decoder.end(rest);
console.log(wrong === '€'); // false
console.log(right === '€'); // true
```

`StringDecoder` **holds incomplete character bytes** until another piece arrives. Calling `end()` flushes its remaining input; an incomplete sequence left at the end is replaced with `�`. [Chapter 15](../15-streams-and-backpressure/README.md) applies this problem to real streams.

Run the complete [example](./example.js):

```sh
cd chapters/13-buffers-bytes-and-text-encoding
npm start
```

Expected output:

```text
String length: 3
UTF-8 bytes: 7
Frame hex: 0007e282acf09f94a7
Decoded note: €🔧
Split decoded separately: false
Split with StringDecoder: true
```

For `€🔧`, JavaScript counts 3 UTF-16 code units. UTF-8 takes 7 bytes. The example's leading `0007` will make sense in the next section.

## 13.4 Bytes need an agreed boundary

Imagine a tiny local tool sending exactly **one support-desk note** as a binary message. A receiver cannot infer the note's end from arbitrary bytes alone. We can define a **frame**, a message whose boundary is written down in its format:

```text
[ 2-byte unsigned length, big-endian ][ exactly N UTF-8 bytes ]
             N = 1..64                     N bytes
```

**Big-endian** means the most significant byte comes first. A length of 7 is written `00 07`. The 2-byte header takes space in addition to the payload, so a valid frame occupies **3–66 bytes**.

Our [reference implementation](./solution.js) calls `Buffer.from(note, 'utf8')` and rejects payloads over 64 bytes. It allocates `2 + payload.length` initialized bytes, writes the length with `writeUInt16BE()`, and copies the payload into position 2. The decoder reads the length with `readUInt16BE()` and requires the **entire frame** to be present, with no extra bytes.

Why refuse extra bytes? If we silently read only the first note, a caller might accidentally concatenate messages and believe they were all processed. A real stream protocol needs an incremental parser, a queue of pending bytes, and limits on untrusted input. Here the decoder receives one complete Buffer, so it needs none of that.

## 13.5 A byte count is not text validation

Even a frame with the right length can contain invalid UTF-8. `Buffer.toString('utf8')` generally produces replacement characters instead of rejecting those bytes. For this toy protocol, the [decoder](./solution.js) uses `new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })`. The `fatal` option makes malformed UTF-8 a `TypeError`; `ignoreBOM: true` means an initial UTF-8 byte-order mark is *preserved* in the result, rather than stripped. The option name is easy to misunderstand.

```js
const invalid = Buffer.from([0xC3, 0x28]);
console.log(invalid.toString('utf8')); // �(
new TextDecoder('utf-8', { fatal: true }).decode(invalid); // throws TypeError
```

The reference also rejects an empty/blank note, invalid length headers, truncated frames, and trailing bytes. Decode only after checking the declared size and the exact frame length. The caller must still limit how much it reads in the first place: by the time this function sees a huge Buffer, the memory is already spent.

Two edge cases are worth knowing. The `fatal` option needs a Node.js build with ICU, which the official builds have. And a JavaScript string can contain half of a surrogate pair, which UTF-8 cannot represent; `Buffer.from()` silently replaces it with `�`, so such a string does not survive the round trip. `note.isWellFormed()` detects it.

## 13.6 Practice and recap

Write the two functions in [the lab](./lab.md) before opening the [explained solution](./solution.md). Copy [the starter](./starter.js) to `lab-answer.js` and implement the frame format yourself. Then run:

```sh
npm test                         # reference implementation
node check.mjs ./solution.js
node check.mjs ./lab-answer.js   # your implementation
```

**Recap:** `string.length` counts UTF-16 code units; `Buffer.byteLength()` counts encoded bytes. A chunk can end in the middle of a character, so join the bytes or use a stateful decoder. A binary message also needs a framing rule: check the declared length against the actual bytes before decoding.

[Previous chapter](../12-reading-and-writing-files/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../14-eventemitter-and-event-lifecycles/README.md)

## Further reading

- [Buffer API](https://nodejs.org/api/buffer.html): allocation, encodings, `subarray()` and the integer read/write methods
- [String decoder](https://nodejs.org/api/string_decoder.html): how incomplete characters are held between writes
- [`util.TextDecoder`](https://nodejs.org/api/util.html#class-utiltextdecoder): the `fatal` and `ignoreBOM` options

[Verification record](../../docs/verification/13-buffers-bytes-and-text-encoding.md)

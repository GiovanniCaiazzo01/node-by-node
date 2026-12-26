# 15. Streams and backpressure

A support-desk export starts with a small file. Later, it may contain thousands of tickets. Reading the entire file into a string and building another string for the result means holding both in memory. What if the destination writes more slowly than the file can be read?

**Streams** let data move in pieces. **Backpressure** means a slow consumer can tell the producer to wait instead of accepting an unlimited queue of pieces. This chapter uses a tiny ticket export to see both ideas, building on [file I/O](../12-reading-and-writing-files/README.md), [UTF-8 bytes](../13-buffers-bytes-and-text-encoding/README.md) and [cancellation](../10-cancellation-and-bounded-concurrency/README.md).

## 15.1 The first piece is not the whole message

A **Readable** supplies pieces of data called *chunks*. A **Writable** accepts them. `fs.createReadStream()` and `fs.createWriteStream()` create these streams for files. A chunk boundary is chosen by reading and buffering behavior. It is **not** a ticket boundary or necessarily a complete UTF-8 character.

Our example file uses **newline-delimited JSON** (NDJSON): one JSON object followed by a line-feed byte (`0a`) per record. A file chunk might contain half a JSON record, several records, or a fragment of a multi-byte symbol. We must collect bytes **until the newline**, then decode that complete line.

Instead of assuming one `chunk` equals one ticket, we keep a small `pending` Buffer. We add bytes up to each line feed and only then parse the line. We allow a final nonempty line without a line feed, but reject an empty line. Each line is limited to **256 UTF-8 bytes**, excluding the newline.

## 15.2 Why a fast producer must listen

Suppose we call `destination.write(piece)` repeatedly in a loop. Its return value can be `false`: the writable's buffer has reached its **high-water mark**. That is a request to stop writing until the `'drain'` event. The chunk was still accepted. If you ignore the signal and keep writing, the queue grows in memory without limit.

```mermaid
sequenceDiagram
    participant P as Producer
    participant W as Writable buffer
    participant D as Slow destination
    P->>W: write(chunk)
    W-->>P: true, keep going
    P->>W: write(chunk)
    W-->>P: false, buffer at high-water mark
    Note over P: stop writing
    W->>D: flush queued chunks
    D-->>W: written
    W-->>P: drain event
    P->>W: write(chunk)
```

```js
// Sketch only: pipeline() is safer for the complete file workflow below.
if (!destination.write(piece)) {
  await new Promise((resume) => destination.once('drain', resume));
}
```

This sketch hangs forever if the destination fails before it drains, so do not use it as a write helper. The Promise-based [`pipeline()`](https://nodejs.org/api/stream.html#streampipelinesource-transforms-destination-options) joins the source, a conversion stage and the destination, and handles both backpressure and cleanup.

A `highWaterMark` is a threshold for asking the producer to slow down, not a cap on process memory. A producer can still hand a stream one very large chunk.

## 15.3 A pipeline can transform records one at a time

The [reference solution](./solution.js) exposes:

```js
await exportTicketSummaries(source, destination, { signal });
```

It accepts a byte-oriented Node.js Readable, a Writable, and an optional `AbortSignal`. Inside it, `pipeline(source, ticketLines, destination, { signal })` runs an **async generator** named `ticketLines`. An async generator is a function that can `yield` output chunks while consuming input with `for await`. It is our conversion stage: it parses a complete ticket and yields a new line such as `#42: open\n`. The pipeline advances this stage as the destination accepts its output.

We use a strict UTF-8 `TextDecoder` on each *complete* line. Splitting a multibyte symbol across file chunks is then harmless; corrupt UTF-8 bytes are rejected. We also require a positive integer ticket ID and one of `open`, `in_progress`, or `resolved`. The per-line limit prevents a line without newlines from making our `pending` buffer grow without bound.

Run the [example](./example.js) from the repository root:

```sh
cd chapters/15-streams-and-backpressure
npm start
```

Expected output:

```text
#42: open
#17: in_progress
#9: resolved
```

The example reads [the fixture](./fixtures/tickets.ndjson) in **seven-byte chunks** and writes summaries to a temporary file. It then prints that small file and removes the temporary directory. The tiny chunk size forces cuts through lines and UTF-8 characters; the file stream default is 64 KiB.

## 15.4 Failure, cancellation and incomplete output

`await pipeline(...)` fulfills only after the pipeline completes. If the source, conversion or destination fails, it rejects and destroys streams that have not already completed. With `{ signal }`, an abort also makes the pipeline reject with an `AbortError`. Destroying a stream can stop future work, but it **does not undo bytes already written**.

For example, a malformed JSON record on line 10 should fail the export rather than silently skip that record. If the destination is a file, the earlier nine summaries may already be there. A caller that needs all-or-nothing publication would write to a disposable path and decide separately when to publish the result. That is the temporary-file pattern from [chapter 12](../12-reading-and-writing-files/README.md).

The converter limits each line, not the total input. If the source is untrusted, such as an HTTP upload, you also need a limit on the whole body; [chapter 24](../24-streaming-request-bodies-and-json-limits/README.md) adds one.

## 15.5 Practice: export ticket summaries without flooding the writer

Complete [the lab](./lab.md) using [starter.js](./starter.js). The checker delivers one byte at a time, splits UTF-8, simulates a stuck destination, injects errors and aborts a pipeline. Compare your design with the [explained solution](./solution.md) only after attempting it.

```sh
test -e lab-answer.js || cp starter.js lab-answer.js
# Implement your answer, then run:
node check.mjs ./lab-answer.js
npm test                       # reference solution
node check.mjs ./solution.js
```

If your implementation ignores backpressure, the test producer can run far ahead while its destination has not accepted the first record.

**Recap:** a chunk is a piece of bytes, not a record, so keep the unfinished part until its delimiter arrives. Let the destination set the pace. Use `pipeline()` to connect stages, because it handles `drain`, errors and cancellation together.

[Previous chapter](../14-eventemitter-and-event-lifecycles/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../16-cryptography-for-applications/README.md)

## Further reading

- [Stream API](https://nodejs.org/api/stream.html): `write()` and `drain`, high-water marks, async iteration and `pipeline()`
- [Backpressuring in Streams](https://nodejs.org/learn/modules/backpressuring-in-streams): the reasoning behind the design
- [File streams](https://nodejs.org/api/fs.html#fscreatereadstreampath-options): `createReadStream()` options

[Verification record](../../docs/verification/15-streams-and-backpressure.md)

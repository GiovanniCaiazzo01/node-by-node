# Explained solution — Let the destination set the pace

The [reference code](./solution.js) uses three parts: `summarize()` validates one finished line, `ticketLines()` converts incoming byte chunks to complete lines, and `exportTicketSummaries()` connects the stages with `pipeline()`.

## Keep only the unfinished line

The async generator starts with an empty `pending` Buffer. For each incoming Buffer, it finds a newline byte (`0x0a`). The bytes before it belong to the current record. If the record ends within this chunk, we pass the complete Buffer to `summarize()` and yield a formatted line. Then we clear `pending` and continue through the rest of the same chunk. If no newline appears, we preserve the bytes and wait for the next chunk.

We check `pending.length + piece.length` **before** concatenating. This makes the 256-byte per-record limit work even when a malicious line arrives one byte at a time. It does not prevent an upstream source from allocating a huge chunk before our code sees it. The last nonempty `pending` Buffer is processed when input ends. A trailing newline is fine; an extra blank line fails because it has zero bytes before its delimiter.

## Decode after the boundary

A UTF-8 symbol such as `🔧` may be split across chunks. Decoding each fragment separately could produce replacement characters. We assemble the complete line *as bytes*, then decode it with `new TextDecoder('utf-8', { fatal: true })`. A malformed encoding throws instead of hiding invalid bytes. `JSON.parse()` detects malformed JSON; explicit checks reject non-object records, invalid IDs and unsupported statuses. The output is a fresh Buffer containing a short summary line.

## Yield into the pipeline

`ticketLines()` is an **async generator**. Each `yield` passes a summary downstream; it does not build one array of all ticket results. `pipeline(source, ticketLines, destination, { signal })` coordinates reading, writing, completion, errors and a cancellation request. When a test holds the destination's first write, the source should not be completely drained. This is the practical difference between yielding output and eagerly collecting it.

The pipeline destroys incomplete streams on failure, but it does **not** roll back output bytes written before a malformed input or failed destination.

## Verify and inspect failures

`npm test` runs the reference checker. `node check.mjs ./lab-answer.js` exercises your copy. Try a line with 257 bytes, an empty record, invalid UTF-8, and aborting a deliberately stuck writer. The [fixture](./fixtures/tickets.ndjson) is small so you can inspect the output by eye.

This approach works because each record is one line. A single large JSON document has no such boundary and needs a streaming JSON parser instead.

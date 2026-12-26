# Lab — Export a ticket file as a stream

The support desk needs a readable summary of tickets stored as newline-delimited JSON. A large export must not call `readFile()` to load all records first or queue every output line against a slow writer.

Copy [starter.js](./starter.js) to `lab-answer.js` and implement:

```js
export async function exportTicketSummaries(source, destination, { signal } = {}) {
  // Complete this function.
}
```

## Input and output contract

- Accept a Node.js `Readable` source and a `Writable` destination. Reject other input types with `TypeError` before starting. `source` supplies **Buffer chunks**; reject non-Buffer chunks with `TypeError`. Do not assume one chunk is one line.
- Input is newline-delimited JSON. Each nonempty line is one JSON object with a positive **safe integer** `id` and `status` equal to `open`, `in_progress`, or `resolved`. Other properties (for example, `title`) may be present and are ignored.
- Each line has at most **256 bytes before its `\n` delimiter**. Accept exactly 256; reject 257 or more with `RangeError`, even if the line arrives in many chunks. Reject empty lines with `SyntaxError` and malformed JSON with the native `SyntaxError`. Reject malformed UTF-8 rather than replacing bad bytes.
- Emit one UTF-8 Buffer per ticket, formatted exactly `#<id>: <status>\n`, in order. A final nonempty line without `\n` is valid. An empty input stream produces empty output.
- Use the Promise-based `pipeline()` from `node:stream/promises` and a streaming conversion stage (an async generator is suitable). Respect destination backpressure: do not collect all input or output into an array. Forward errors and accept an optional `signal` for pipeline cancellation. Completion resolves; errors reject. Do not swallow errors or retry.
- Do not write permanent files from inside your helper. The caller owns the streams and decides where output goes. `pipeline()` normally ends the destination.

Example input:

```text
{"id":42,"status":"open","title":"Refund 🔧"}
{"id":9,"status":"resolved"}
```

Expected output:

```text
#42: open
#9: resolved
```

## Check the result

```sh
cd chapters/15-streams-and-backpressure
test -e lab-answer.js || cp starter.js lab-answer.js
# Edit lab-answer.js.
node check.mjs ./lab-answer.js
npm test
```

One test pauses the first destination write and checks that the producer has **not** consumed all 600 records while the writer is blocked. After trying the lab, read [solution.md](./solution.md) and [solution.js](./solution.js).

Think about two questions: Why can't we call `JSON.parse()` for every input chunk? Why might an export file contain a partial result after an aborted pipeline even though the Promise rejected?

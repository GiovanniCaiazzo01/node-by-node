# Lab — one reliable IPC request and reply

Your support-desk service needs a result from a **trusted Node.js child**. Unlike stdout, the IPC channel carries messages with named fields. Implement `requestTicket(ticketId, { forkChild = fork, timeoutMs = 2000 } = {})` in a copy of [ipc-starter.mjs](./ipc-starter.mjs). Do not read [ipc-solution.md](./ipc-solution.md) until you have tried.

## Contract

1. Validate the ticket ID before launching: a string of 1–32 ASCII letters, digits, underscores or hyphens. Throw `TypeError` otherwise. Require a function for `forkChild`; require `timeoutMs` to be a safe integer between 1 and 10,000 inclusive, or throw `RangeError`.
2. Fork [ipc-child.mjs](./ipc-child.mjs) using its **absolute module-relative path**, an empty argument array, and `{ execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'], serialization: 'json' }`. `forkChild` is a trusted test seam, not a user-supplied plugin.
3. Generate a fresh `randomUUID()` for each request. Send exactly `{ kind: 'ticket.request', requestId, ticketId }`. A `send()` callback confirms sending, **not completion**. A `false` return can indicate IPC backlog; do not reject solely because of it.
4. Accept **one** reply. For either `{ kind: 'ticket.result', requestId, ticketId, summary }` or `{ kind: 'ticket.error', requestId, ticketId, message }`, require both identity fields to match the request. A successful summary must be a nonempty string of at most **256 UTF-8 bytes**. An error message must be a nonempty string of at most **128 JavaScript characters**. Reject malformed, unknown, mismatched or duplicate replies. Never turn a remote error into a successful return value.
5. Observe the child's `error`, `disconnect` and `close` events. Disconnection before a reply, a nonzero exit, a signal, a send failure and no reply must all reject. Wait for `close` before settling, even if a message arrived. On protocol failure or timeout, request termination with `kill()`, then wait for `close`. Clear the timer and remove listeners after `close`, both for success and failure.

Only one request is sent per fork. The child closes its channel when finished. The timeout requests termination, but a process that ignores the signal can outlive it.

## Try and check

```sh
test -e ipc-answer.mjs || cp ipc-starter.mjs ipc-answer.mjs
# Implement ipc-answer.mjs, then:
IPC_CHECK_TARGET=./ipc-answer.mjs npm run ipc:test
npm run ipc:test  # reference only
```

The checker exercises real child processes and deterministic fake process lifecycles. The real examples include a normal reply, an application failure (`missing`) and a non-responding child (`hang`). The fake covers message identity, duplicate responses, transport failures, send backlog, exit ordering and cleanup.

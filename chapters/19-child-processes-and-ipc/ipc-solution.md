# Explained solution — a reply is not the end of a process

The reference [ipc-runner.mjs](./ipc-runner.mjs) uses one `fork()` per ticket. A real service would keep a few children alive instead, and the `requestId` would then match each reply to its caller.

**Step 1: choose the child.** `fileURLToPath(new URL('./ipc-child.mjs', import.meta.url))` resolves the trusted script without relying on the working directory. We explicitly set `execArgv: []` to avoid passing the parent's Node flags into the child. The standard streams are ignored; IPC is the fourth `stdio` entry.

**Step 2: give the reply an identity.** A fresh `randomUUID()` becomes `requestId`. The child copies both `requestId` and `ticketId` into its response. This lets the parent reject a reply for a different job. The child returns either a result or a named application error.

**Step 3: separate sending and completing.** `child.send()` serializes a message. Its callback can report that the send failed, but cannot say whether the child processed the ticket. The boolean return may be false under backlog, so the reference does not interpret it as an application error. The parent validates the reply's kind, fields and size, then records it without resolving yet.

**Step 4: finish on close.** The child sends its response and then calls `process.disconnect()` inside the send callback. The parent still waits for `close`. A transport error, duplicated or invalid response, signal termination or nonzero exit defeats a previously received result. If the channel disconnects before the reply, it cannot accept a result afterward. A separate failure record preserves the first rejection value, including `undefined` from a synchronous throw. The parent removes all listeners and clears the deadline timer after `close`.

**Step 5: handle jobs that never answer.** A timer asks the child to terminate. The returned Promise waits for `close` so it does not silently lose track of a still-running process. If the child ignores the signal, the Promise stays pending past the deadline.

Run `npm run ipc:test` for the full reference checker. Use `IPC_CHECK_TARGET=./ipc-starter.mjs npm run ipc:test` to see why a fixed return value is not a protocol.

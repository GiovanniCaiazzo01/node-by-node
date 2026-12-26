# Explained solution — use `close` to decide the outcome

The reference is [runner.mjs](./runner.mjs). Start by validating the identifier, factory and output budget. Invalid input should not create an operating-system process. `process.execPath` selects the current Node runtime, and `fileURLToPath(new URL('./report-child.mjs', import.meta.url))` identifies the trusted script independently of the caller's working directory.

The parent listens to both stdout and stderr. It stores `Buffer` chunks rather than decoding each chunk independently, because a UTF-8 character can be split between reads. The combined byte count is checked **before** a chunk is retained. On overflow the parent records the failure and requests termination. An exception from `kill()` leaves that failure in place. The parent waits for `close` before rejecting.

The child's `error` event is important for launch failures such as `ENOENT`. **Stdout and stderr are separate streams**, and each can emit its own `error` event. Without a listener, such a stream error becomes an uncaught exception in the parent. The reference records the first failure and requests termination on a pipe error or overflow. On `close`, it removes the listeners and checks the recorded failure, signal and exit code. On success it decodes stdout once. See the [`close` event](https://nodejs.org/api/child_process.html#event-close).

The `spawnChild` option permits tests to supply a fake child. That fake emits `exit` before its final stdout data and then emits `close`. A solution that resolves on `exit` loses bytes; the reference does not.

Run:

```sh
npm test
CHECK_TARGET=./starter.mjs npm test # expected to fail; it is incomplete
```

**Limitations:** a child that ignores `SIGTERM` keeps this Promise pending. The output cap limits what the parent stores, not the CPU or memory the child uses, so this is not a way to run untrusted programs. [Section 19.5](./README.md#195-where-ipc-fits) moves from plain output to structured messages.

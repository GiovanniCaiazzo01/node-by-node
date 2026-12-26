# 19. Child processes and IPC

Your support-desk service needs to run a trusted reporting program. The program might fail, print diagnostics or keep running. **How can the server launch it without blocking JavaScript, and how does it know when the result is complete?**

Chapter 18 used [Worker threads](../18-worker-threads-and-cpu-bound-work/README.md) to run JavaScript in another thread. Here we use **a child process**: a separate operating-system process with its own memory and runtime. The parent communicates with it through streams. Unlike a Worker, a child can be a different executable, not just JavaScript.

## 19.1 Start a program, not a shell command

`spawn(executable, args, options)` starts a new process asynchronously. `args` is an array, so the user-supplied ticket ID is passed as one argument rather than interpolated into a command string. With `shell: false`, which is the default, no shell ever interprets it, so `$(whoami)` would be just an odd ticket ID. The child still receives that text, so our lab also validates ticket IDs before launching anything.

In [runner.mjs](./runner.mjs), `process.execPath` points to the current Node executable. We start the trusted [report-child.mjs](./report-child.mjs) script by its module-relative path, rather than assuming which directory the caller uses.

The [example](./example.mjs) runs one report and then a report that fails:

```sh
cd chapters/19-child-processes-and-ipc
npm start
```

Expected output:

```text
Ticket T-42 exported
Failure detected: child exited with code 3: ticket unavailable
```

Never combine `shell: true`, or `exec()`, with untrusted input. A shell interprets operators and substitutions, and that is how command injection happens.

## 19.2 Output arrives in chunks

The child writes bytes to **stdout** for its normal result and **stderr** for diagnostics. The parent receives two readable streams. A `data` event contains a chunk of bytes; it is not necessarily a whole line or a complete UTF-8 character. We collect bounded `Buffer` chunks and decode them only after the streams close. Chapter 13 explains [UTF-8 byte boundaries](../13-buffers-bytes-and-text-encoding/README.md), and chapter 15 explains [stream backpressure](../15-streams-and-backpressure/README.md).

Collecting output into one string is convenient for a tiny report, but dangerous for an unbounded one. The reference implementation counts **combined stdout and stderr bytes** and requests termination when the limit is crossed. The defaults are 1024 bytes and a 2-second timeout. The parent must keep reading while the child runs. If nobody reads a full pipe, the child blocks on its next write and never exits.

## 19.3 `exit` is not `close`

An `exit` event means the child ended. Its stdout and stderr pipes may still contain bytes. A `close` event means the process has ended **and** its standard I/O streams have closed. That is when this program evaluates its final result. `close` always comes after `exit`, or after `error` if the launch failed.

The parent distinguishes launch and pipe errors, a nonzero exit code, and termination by a signal. **The child and its stdout/stderr streams emit errors separately**: a stream error without its own listener can crash the parent. Our collector records that failure, asks the child to stop and waits for `close` before rejecting. Our checker simulates bytes arriving after `exit` but before `close`, which would be lost by an incorrect `exit`-only implementation.

`spawn()` can send a termination signal after its `timeout` expires, but the default `SIGTERM` can be caught or ignored by the child. Processes that the child started itself may also survive it. A supervisor for less cooperative programs would follow up with `SIGKILL`.

## 19.4 Practice the lifecycle

Implement `runReport` independently in [starter.mjs](./starter.mjs) using the requirements in the [lab](./lab.md). Check it, then read the [explained solution](./solution.md) and the reference implementation.

```sh
test -e lab-answer.mjs || cp starter.mjs lab-answer.mjs
# Implement lab-answer.mjs, then:
CHECK_TARGET=./lab-answer.mjs npm test
npm test  # checks runner.mjs
```

The checker runs real child processes that succeed, fail, print too much or hang. It also uses a fake child to control the order of events.

## 19.5 Where IPC fits

`spawn()` provides streams, but `child_process.fork()` starts a Node.js child with an **inter-process communication (IPC)** channel. The parent uses `child.send()`; the child receives a `message` event through `process.on('message')`. Messages are serialized objects, not lines of text to parse. The callback of `send()` reports whether the message was sent, **not** whether the child completed the job. A `false` return value means the channel is closed or has a backlog of unsent messages, so it does not tell you on its own that the request failed.

## 19.6 Request and reply over IPC

In [ipc-example.mjs](./ipc-example.mjs), the support-desk parent requests a ticket summary from [ipc-child.mjs](./ipc-child.mjs). The child receives one request, sends one reply, disconnects and exits. Try it after the first lab:

```sh
npm run ipc:example
```

Expected output:

```text
Ticket T-42 ready
Request failed: ticket request failed: ticket not found
```

Read the parent [ipc-runner.mjs](./ipc-runner.mjs). It forks the **trusted local module** using an absolute path. Setting `execArgv: []` keeps the parent's Node command-line flags out of this child. `serialization: 'json'` makes the message format explicit. We ignore the three normal streams because this child has nothing to print. Forking a process for one small lookup is wasteful; we do it here to keep the protocol visible.

The parent sends `{ kind: 'ticket.request', requestId, ticketId }`. A fresh `requestId` labels each request; the child copies both identifiers into the reply. On receiving a message, the parent checks the reply kind, identity and length. A mismatched, duplicate or malformed reply causes an error. A `ticket.error` reply is an application failure, not a successful value.

A reply also does **not** mean the process exited cleanly. The child calls `process.disconnect()` after submitting its reply. The parent waits for `close`, then checks any transport error, the signal or exit code, and the recorded reply. If the child disconnects or exits without a reply, it rejects. On an invalid reply or a timeout, it calls `kill()` and still waits for `close`, so it never loses track of a running process.

```mermaid
sequenceDiagram
    participant P as Parent
    participant C as Child
    P->>C: fork()
    P->>C: send(request with requestId)
    Note over P: start the timeout
    C-->>P: message (reply with same requestId)
    Note over P: validate and record, do not resolve yet
    C-->>P: disconnect
    C-->>P: exit, then close
    Note over P: check failure, signal, exit code and reply
    Note over P: resolve or reject
```

Practice independently with the [IPC lab](./ipc-lab.md) and [starter](./ipc-starter.mjs). Compare with the [explained solution](./ipc-solution.md), then run:

```sh
npm run ipc:test
IPC_CHECK_TARGET=./ipc-starter.mjs npm run ipc:test # expected failure
```

The size check on a reply happens **after** Node.js has deserialized it, so it catches bugs in a trusted child but does not protect your memory from a hostile one.

**Recap:** use `spawn()` for any program and `fork()` for a Node.js child that exchanges messages. Pass arguments as an array, never through a shell. Limit the output you keep. Sending a message is not the same as finishing a job, and `exit` is not the same as `close`: decide the outcome at `close`.

[Previous chapter](../18-worker-threads-and-cpu-bound-work/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../20-memory-garbage-collection-and-lifecycle-basics/README.md)

## Further reading

- [Child process API](https://nodejs.org/api/child_process.html): `spawn()`, `fork()`, stdio options and the order of `exit` and `close`
- [`subprocess.send()`](https://nodejs.org/api/child_process.html#subprocesssendmessage-sendhandle-options-callback): what the callback and return value mean

[Verification record](../../docs/verification/19-child-processes-and-ipc.md)

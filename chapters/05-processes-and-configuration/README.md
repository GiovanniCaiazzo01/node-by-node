# 5. Processes and configuration

Your support-desk scripts now run on your laptop. Soon the same code will run on a teammate's machine or inside a service. How will it know which queue to work on, how much work to take, and whether it should stop?

A **process** is one running instance of a program. Each time you start `node example.js`, the operating system starts a Node.js process. That process receives an **environment** from its parent, can report whether it succeeded, and may be asked to stop.

In this chapter you will give a small support-desk program configuration, reject mistakes before doing work, and observe how a process responds to a termination signal.

## 5.1 Give the program a setting

An **environment variable** is a named value supplied to a process from outside its source code. Node.js exposes these values through `process.env`. The value is a string when defined, not a number or boolean. A missing variable reads as `undefined`.

Suppose we want to label a queue without editing code. From this chapter's directory, run:

```sh
SUPPORT_DESK_NAME="Support Desk" node example.js
```

You should see:

```text
Queue: Support Desk
Batch size: 3
Dry run: yes
```

The shell supplies `SUPPORT_DESK_NAME` to the new process. `BATCH_SIZE` and `DRY_RUN` were not supplied, so the program uses its defaults. A *dry run* shows what a task would do without changing anything. This script only prints its settings, so here the value is just an example.

Nothing validates environment values for you. The program has to do it. Try:

```sh
SUPPORT_DESK_NAME="Support Desk" BATCH_SIZE=0 node example.js
```

The program reports `Configuration error: BATCH_SIZE must be an integer from 1 to 20` to standard error and finishes with exit status `1`. A value such as `"7"` might look numeric to a human, but it is still a string in `process.env`.

## 5.2 Parse once, before starting work

Open [config.js](./config.js). It exports `readConfig(env)`, a function that receives a plain object rather than reading the process directly. Passing the environment in makes it easy to test valid and invalid settings without changing the test runner's own environment.

The parser asks three questions:

1. Is `SUPPORT_DESK_NAME` a non-empty string? This is **required**. Whitespace at either end is removed.
2. Is `BATCH_SIZE` a whole number from `1` to `20`? It defaults to `3`. The parser checks the entire string before converting it, then checks the numeric range. Inputs such as `0`, `3.5`, `7x` and an enormous number are rejected.
3. Is `DRY_RUN` exactly `true` or `false`? It defaults to `true` and becomes a JavaScript boolean. Anything else, such as `FALSE`, is an error.

The result has ordinary JavaScript values:

```js
{
  name: 'Support Desk',
  batchSize: 3,
  dryRun: true
}
```

Compare that with [example.js](./example.js):

```js
import process from 'node:process';
import { readConfig } from './config.js';

try {
  const config = readConfig(process.env);
  console.log(`Queue: ${config.name}`);
  console.log(`Batch size: ${config.batchSize}`);
  console.log(`Dry run: ${config.dryRun ? 'yes' : 'no'}`);
} catch (error) {
  console.error(`Configuration error: ${error.message}`);
  process.exitCode = 1;
}
```

`console.log` writes normal output to **stdout**; `console.error` writes errors to **stderr**. These are different output streams. The program checks configuration before printing a successful plan. In a real service, do the same before opening ports or connections.

Name the setting in an error message, but do not print its value: it may be a secret. For the same reason, never write the whole of `process.env` to a log. Environment variables are convenient, but debugging tools and child processes can read them.

## 5.3 A file is another way to supply settings

The checked-in [example.env](./example.env) contains only public example values:

```dotenv
SUPPORT_DESK_NAME="Demo queue"
BATCH_SIZE=4
DRY_RUN=true
```

Node.js supports a `--env-file` command-line option that reads values from a file **before** the program starts. Try:

```sh
node --env-file=example.env example.js
```

Expected output:

```text
Queue: Demo queue
Batch size: 4
Dry run: yes
```

The path is resolved relative to your working directory. An already-defined environment variable takes priority over the matching value in the file. Verify that by running:

```sh
SUPPORT_DESK_NAME=Override node --env-file=example.env example.js
```

The first line becomes `Queue: Override`. If the file may be missing, use `--env-file-if-exists`; `--env-file` treats a missing file as an error.

A real `.env` file may contain private values. Keep those files out of version control; this directory's [.gitignore](./.gitignore) excludes `.env`. A dotenv file is plain text, so anyone who can read it can read the secrets in it.

## 5.4 Tell the caller what happened

A process can finish with an **exit code**. By convention, code `0` means success and a nonzero code means a problem. Shell scripts and automated systems can check that code instead of guessing from printed text.

Try the normal and failed cases:

```sh
SUPPORT_DESK_NAME="Support Desk" node example.js
env -u SUPPORT_DESK_NAME node example.js
```

After either command, Bash or Zsh can show the last exit code with `echo $?`. In Fish, use `echo $status`. For the first command the code should be `0`; for the second it should be `1`. The `env -u` utility unsets just that variable for the child process, even if your interactive shell previously exported it.

Why set `process.exitCode = 1` instead of calling `process.exit(1)`? Node.js can finish naturally when no work remains, giving pending output a chance to flush. Calling `process.exit()` forces termination and can truncate writes to stdout or stderr. The parser does not start a timer or network connection, so after logging an error the program has no further work and exits normally with the chosen code.

## 5.5 What if the process is asked to stop?

An operating system can send a **signal** to a process. On Linux and macOS, `SIGINT` commonly comes from pressing Control-C in a terminal; `SIGTERM` requests termination, for example from a process manager. A signal is a request the program may handle, not a JavaScript exception.

Open [worker.js](./worker.js). A repeating timer keeps the process alive, standing in for real work. A listener handles both signals:

```js
function stop(signal) {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  console.log(`Stopped after ${signal}`);
  process.exitCode = 0;
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
```

Run it:

```sh
SUPPORT_DESK_NAME="Support Desk" node worker.js
```

It prints `READY: Support Desk`, then periodically says it is waiting. Press Control-C. On a typical Linux/macOS terminal you should see `Stopped after SIGINT` and return to the shell. A process manager would send `SIGTERM` instead, and the same handler would run.

Installing a `SIGINT` or `SIGTERM` listener replaces Node.js's default exit behavior for that signal on non-Windows platforms. If the handler does not stop ongoing work or release resources, the program can stay alive. Here, clearing the timer removes its one repeating task. With no work left, the process exits. The code is `0` because the worker stopped as requested; a failed cleanup should report a nonzero code. `SIGKILL` cannot be caught, so no handler runs for it.

A server needs more than this. It has open connections and jobs in progress to finish before it exits, and a deadline for finishing them. [Chapter 45](../45-configuration-startup-and-graceful-shutdown/README.md) covers graceful shutdown.

## 5.6 Practice and verify

Complete the [lab](./lab.md) without opening the [solution](./solution.md). You'll write another tiny command that uses the existing validated configuration and returns a useful exit code.

You need Node.js and npm from [chapter 2](../02-installing-nodejs-with-nvm/README.md). From the repository root:

```sh
cd chapters/05-processes-and-configuration
SUPPORT_DESK_NAME="Support Desk" npm start
npm test
```

`npm test` checks normal configuration, rejected values, environment-file precedence, exit codes, the separate solution and signal handling. To test your own `lab-answer.js` in this directory, run:

```sh
node check.mjs ./lab-answer.js
```

The signal tests are skipped on Windows, where signals work differently.

**Recap:** environment values arrive as strings, so parse and validate them before work begins. The exit code tells the caller whether the program succeeded. Once you handle a signal, stopping is your responsibility.

[Previous chapter](../04-modules-and-essential-typescript/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../06-callbacks-and-error-first-apis/README.md)

## Further reading

- [Process API](https://nodejs.org/api/process.html): `process.env`, `process.exitCode` and [signal events](https://nodejs.org/api/process.html#signal-events)
- [`--env-file`](https://nodejs.org/api/cli.html#--env-filefile): file format and precedence
- [`process.exit()`](https://nodejs.org/api/process.html#processexitcode): why it can lose output

[Verification record](../../docs/verification/05-processes-and-configuration.md)

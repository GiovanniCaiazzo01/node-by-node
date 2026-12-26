// An independent Node process with asynchronous *simulated* downstream work.
// This deliberately does not consume a BullMQ queue or send email.
if (!process.send) throw new Error('run this file as a forked IPC consumer');

const active = new Set();
let stopping = false;

function maybeExit() {
  if (stopping && active.size === 0 && process.connected) process.disconnect();
}

process.on('message', message => {
  if (message?.type === 'stop') {
    stopping = true;
    maybeExit();
    return;
  }
  if (message?.type !== 'job' || stopping ||
      !Number.isSafeInteger(message.id) || message.id < 1 ||
      !Number.isSafeInteger(message.delayMs) ||
      message.delayMs < 1 || message.delayMs > 1_000 ||
      active.has(message.id) || active.size >= 2) {
    process.send({ type: 'invalid' });
    return;
  }

  active.add(message.id);
  setTimeout(() => {
    active.delete(message.id);
    process.send?.({ type: 'done', id: message.id, pid: process.pid });
    maybeExit();
  }, message.delayMs);
});

process.send({ type: 'ready', pid: process.pid });

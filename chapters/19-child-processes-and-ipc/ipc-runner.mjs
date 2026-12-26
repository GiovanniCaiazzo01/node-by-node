import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const childScript = fileURLToPath(new URL('./ipc-child.mjs', import.meta.url));

export function requestTicket(ticketId, { forkChild = fork, timeoutMs = 2000 } = {}) {
  if (typeof ticketId !== 'string' || !/^[a-zA-Z0-9_-]{1,32}$/.test(ticketId)) {
    throw new TypeError('ticketId must have 1–32 ASCII letters, digits, _ or -');
  }
  if (typeof forkChild !== 'function') throw new TypeError('forkChild must be a function');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10_000) {
    throw new RangeError('timeoutMs must be an integer from 1 to 10000');
  }

  const requestId = randomUUID();
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = forkChild(childScript, [], {
        execArgv: [],
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
        serialization: 'json',
      });
      if (!child || typeof child.send !== 'function' || typeof child.kill !== 'function') {
        throw new TypeError('forkChild must return an IPC child');
      }
    } catch (error) {
      reject(error);
      return;
    }

    let reply;
    let received = false;
    let failure;
    let disconnected = false;
    let closed = false;

    const fail = (reason) => {
      if (closed || failure) return;
      failure = { reason };
      // A signal requests termination; it is not a hard process-tree deadline.
      try { child.kill(); } catch { /* Wait for close to report the original error. */ }
    };
    const onMessage = (message) => {
      if (closed || failure) return;
      if (received) return fail(new Error('duplicate IPC reply'));
      if (disconnected) return;
      if (!message || typeof message !== 'object' || Array.isArray(message) ||
          message.requestId !== requestId || message.ticketId !== ticketId) {
        return fail(new Error('IPC reply identity mismatch'));
      }
      if (message.kind === 'ticket.result' && typeof message.summary === 'string' &&
          Buffer.byteLength(message.summary, 'utf8') > 0 &&
          Buffer.byteLength(message.summary, 'utf8') <= 256) {
        reply = message;
      } else if (message.kind === 'ticket.error' && typeof message.message === 'string' &&
                 message.message.length > 0 && message.message.length <= 128) {
        reply = message;
      } else {
        return fail(new Error('invalid IPC reply'));
      }
      received = true;
    };
    const onError = (error) => fail(error);
    const onDisconnect = () => { disconnected = true; };
    const onClose = (code, signal) => {
      closed = true;
      clearTimeout(timer);
      child.off('message', onMessage);
      child.off('error', onError);
      child.off('disconnect', onDisconnect);
      child.off('close', onClose);
      if (failure) return reject(failure.reason);
      if (signal !== null) return reject(new Error(`IPC child terminated by ${signal}`));
      if (code !== 0) return reject(new Error(`IPC child exited with code ${code}`));
      if (!received) return reject(new Error(disconnected ? 'IPC disconnected before reply' : 'IPC child closed before reply'));
      if (reply.kind === 'ticket.error') return reject(new Error(`ticket request failed: ${reply.message}`));
      resolve(reply.summary);
    };
    child.on('message', onMessage);
    child.on('error', onError);
    child.on('disconnect', onDisconnect);
    child.once('close', onClose);

    const timer = setTimeout(() => fail(new Error('IPC request timed out')), timeoutMs);
    try {
      // This callback confirms sending, not that the child processed the request.
      child.send({ kind: 'ticket.request', requestId, ticketId }, (error) => {
        if (error) fail(error);
      });
    } catch (error) {
      fail(error);
    }
  });
}

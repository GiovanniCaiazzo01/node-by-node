import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./report-child.mjs', import.meta.url));

export function runReport(ticketId, { spawnChild = spawn, maxOutputBytes = 1024 } = {}) {
  if (typeof ticketId !== 'string' || !/^[a-zA-Z0-9_-]{1,32}$/.test(ticketId)) {
    throw new TypeError('ticketId must contain 1–32 ASCII letters, digits, _ or -');
  }
  if (typeof spawnChild !== 'function') throw new TypeError('spawnChild must be a function');
  if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes < 1 || maxOutputBytes > 65_536) {
    throw new RangeError('maxOutputBytes must be an integer from 1 to 65536');
  }

  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawnChild(process.execPath, [script, ticketId], {
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 2000,
      });
      if (!child?.stdout || !child?.stderr) throw new TypeError('missing child output streams');
    } catch (error) {
      reject(error);
      return;
    }

    const out = [];
    const err = [];
    let bytes = 0;
    let failure;

    function fail(reason, terminate = false) {
      if (failure) return;
      failure = { reason };
      if (terminate) {
        try { child.kill(); } catch { /* Wait for close and report the first failure. */ }
      }
    }

    function collect(parts) {
      return (chunk) => {
        if (failure) return;
        const buffer = Buffer.from(chunk);
        bytes += buffer.length;
        if (bytes > maxOutputBytes) {
          fail(new Error('child output limit exceeded'), true);
          return;
        }
        parts.push(buffer);
      };
    }

    const onOut = collect(out);
    const onErr = collect(err);
    const onError = (error) => fail(error);
    const onStreamError = (error) => fail(error, true);
    const onClose = (code, signal) => {
      child.stdout.off('data', onOut);
      child.stderr.off('data', onErr);
      child.stdout.off('error', onStreamError);
      child.stderr.off('error', onStreamError);
      child.off('error', onError);
      if (failure) return reject(failure.reason);
      if (signal !== null) return reject(new Error(`child terminated by ${signal}`));
      if (code !== 0) {
        const details = Buffer.concat(err).toString('utf8').trim();
        return reject(new Error(`child exited with code ${code}${details ? `: ${details}` : ''}`));
      }
      resolve(Buffer.concat(out).toString('utf8'));
    };

    child.stdout.on('data', onOut);
    child.stderr.on('data', onErr);
    child.stdout.on('error', onStreamError);
    child.stderr.on('error', onStreamError);
    child.on('error', onError);
    child.once('close', onClose);
  });
}

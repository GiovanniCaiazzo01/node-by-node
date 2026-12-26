import { PermanentNoticeError } from './notice.mjs';

// A deterministic teaching model: these delays are recorded, NOT waited for.
// BullMQ owns scheduling and state transitions in a real Redis-backed queue.
export async function inspectAttempts(processor, job, { attempts = 3, baseDelayMs = 1_000 } = {}) {
  if (typeof processor !== 'function') throw new TypeError('processor must be a function');
  if (!Number.isSafeInteger(attempts) || attempts < 1 || attempts > 5 ||
      !Number.isSafeInteger(baseDelayMs) || baseDelayMs < 1 || baseDelayMs > 60_000) {
    throw new RangeError('bounded attempts (1–5) and base delay (1–60000ms) required');
  }
  const plannedDelaysMs = [];
  for (let number = 1; number <= attempts; number++) {
    try {
      await processor(job);
      return { state: 'completed', attemptsMade: number, plannedDelaysMs };
    } catch (error) {
      if (error instanceof PermanentNoticeError) {
        return { state: 'failed', reason: 'permanent', attemptsMade: number, plannedDelaysMs };
      }
      if (number === attempts) {
        return { state: 'failed', reason: 'exhausted', attemptsMade: number, plannedDelaysMs };
      }
      plannedDelaysMs.push(baseDelayMs * 2 ** (number - 1));
    }
  }
}

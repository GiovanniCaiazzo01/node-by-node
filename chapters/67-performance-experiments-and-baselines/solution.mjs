import { summarizeMeasured } from './baseline.mjs';

export function summarizeBaseline({ warmup, measured, elapsedMs }) {
  if (!Array.isArray(warmup)) throw new TypeError('warmup must be an array');
  return summarizeMeasured(measured, elapsedMs);
}

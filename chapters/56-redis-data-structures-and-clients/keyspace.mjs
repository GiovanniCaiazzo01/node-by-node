import { randomUUID } from 'node:crypto';

export const LOCAL_URL = 'redis://127.0.0.1:16379';
export const TTL_SECONDS = 90;

// This lesson intentionally permits only the dedicated loopback lab endpoint.
export function assertLocalUrl(url = LOCAL_URL) {
  if (url !== LOCAL_URL) {
    throw new Error('Use the chapter-only Redis endpoint on 127.0.0.1:16379');
  }
  return url;
}

export function keysFor(runId = randomUUID()) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(runId)) {
    throw new TypeError('Expected a generated UUID run ID');
  }
  const base = `desk:ch56:${runId}`;
  return Object.freeze({
    notice: `${base}:notice`,
    ticket: `${base}:ticket`,
    tags: `${base}:tags`,
    lab: `${base}:lab`,
  });
}

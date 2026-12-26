export class UpstreamError extends Error {
  constructor(kind, message, status) {
    super(message);
    this.name = 'UpstreamError';
    this.kind = kind;
    if (status !== undefined) this.status = status;
  }
}

function ticketUrl(baseUrl, ticketId) {
  if (typeof ticketId !== 'string' || !/^T-[1-9][0-9]{0,5}$/.test(ticketId)) {
    throw new TypeError('ticketId must be T- followed by 1–6 digits');
  }
  const url = new URL(baseUrl);
  // Only a trusted service origin belongs here, never a client-supplied URL.
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new TypeError('baseUrl must be a plain HTTP(S) service origin');
  }
  url.pathname = `/tickets/${encodeURIComponent(ticketId)}`;
  return url;
}

async function readSmallJson(response, maxBytes) {
  if (!response.body) throw new UpstreamError('invalid_data', 'upstream response has no body');
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  let finished = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        break;
      }
      length += value.byteLength;
      if (length > maxBytes) throw new UpstreamError('too_large', 'upstream body exceeds byte limit');
      chunks.push(Buffer.from(value));
    }
  } finally {
    if (!finished) {
      try { await reader.cancel(); } catch { /* An abort can also cancel the reader. */ }
    }
    reader.releaseLock();
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true })
      .decode(Buffer.concat(chunks, length));
    return JSON.parse(text);
  } catch {
    throw new UpstreamError('invalid_data', 'upstream body is not valid UTF-8 JSON');
  }
}

function validateTicket(value, requestedId) {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== 3 ||
      value.id !== requestedId || typeof value.title !== 'string' ||
      value.title.trim() === '' || value.title.length > 80 ||
      !['open', 'in_progress', 'resolved'].includes(value.status)) {
    throw new UpstreamError('invalid_data', 'upstream ticket does not match the expected shape');
  }
  return { id: value.id, title: value.title, status: value.status };
}

// A small, single-request client: retries, connection tuning and SSRF defense
// for arbitrary destinations are deliberately outside this chapter.
export async function fetchTicket(baseUrl, ticketId, options = {}) {
  const url = ticketUrl(baseUrl, ticketId);
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object');
  }
  const { signal, timeoutMs = 500, maxBytes = 512 } = options;
  if (signal !== undefined && !(signal instanceof AbortSignal)) {
    throw new TypeError('signal must be an AbortSignal');
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30_000 ||
      !Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 8_192) {
    throw new RangeError('invalid timeoutMs or maxBytes');
  }
  const deadline = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
  try {
    const response = await fetch(url, {
      method: 'GET', headers: { Accept: 'application/json' },
      signal: combined, redirect: 'error',
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new UpstreamError('http', `upstream returned HTTP ${response.status}`, response.status);
    }
    const mediaType = response.headers.get('content-type') ?? '';
    if (!/^application\/json\s*(?:;\s*charset=utf-8\s*)?$/i.test(mediaType)) {
      await response.body?.cancel();
      throw new UpstreamError('invalid_data', 'upstream did not send application/json');
    }
    const value = await readSmallJson(response, maxBytes);
    return validateTicket(value, ticketId);
  } catch (error) {
    if (error instanceof UpstreamError) throw error;
    if (combined.aborted) {
      throw new UpstreamError(deadline.aborted ? 'timeout' : 'canceled',
        deadline.aborted ? 'upstream request timed out' : 'upstream request canceled');
    }
    throw new UpstreamError('network', 'upstream request failed');
  }
}

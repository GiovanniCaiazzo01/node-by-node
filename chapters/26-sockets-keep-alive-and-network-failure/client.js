import { Agent, request } from 'node:http';

export class ProbeError extends Error {
  constructor(kind, message, status) {
    super(message);
    this.name = 'ProbeError';
    this.kind = kind;
    if (status !== undefined) this.status = status;
  }
}

// A deliberately local HTTP/1.1 probe. The caller owns and closes the Agent.
export function probeTicket(port, options = {}) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object');
  }
  const { agent, timeoutMs = 300, maxBytes = 256 } = options;
  if (!Number.isSafeInteger(port) || port < 1 || port > 65_535 ||
      !(agent instanceof Agent) ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30_000 ||
      !Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 8_192) {
    throw new RangeError('invalid port, agent, timeoutMs, or maxBytes');
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let receivedHeaders = false;
    let timer;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(result);
    };

    const req = request({
      host: '127.0.0.1', port, path: '/tickets/T-42', method: 'GET', agent,
      headers: { Accept: 'text/plain' },
    }, (res) => {
      receivedHeaders = true;
      if (settled) { res.destroy(); return; }
      if (res.statusCode !== 200) {
        finish(new ProbeError('http', `server returned HTTP ${res.statusCode}`, res.statusCode));
        req.destroy();
        return;
      }
      const reusedSocket = req.reusedSocket;
      const chunks = [];
      let length = 0;
      res.on('data', (chunk) => {
        if (settled) return;
        length += chunk.length;
        if (length > maxBytes) {
          finish(new ProbeError('too_large', 'response exceeded byte limit'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        if (settled) return;
        if (!res.complete) {
          finish(new ProbeError('incomplete', 'response ended before all bytes arrived'));
          return;
        }
        try {
          const body = new TextDecoder('utf-8', { fatal: true })
            .decode(Buffer.concat(chunks, length));
          finish(null, { status: res.statusCode, body, reusedSocket });
        } catch {
          finish(new ProbeError('invalid_data', 'response was not UTF-8'));
        }
      });
      res.on('error', () => finish(new ProbeError('incomplete', 'response stream failed')));
      res.on('close', () => {
        if (!settled) finish(new ProbeError('incomplete', 'response connection closed early'));
      });
    });

    req.on('error', () => finish(new ProbeError(receivedHeaders ? 'incomplete' : 'network',
      'HTTP connection failed')));
    req.on('close', () => {
      if (!settled) finish(new ProbeError(receivedHeaders ? 'incomplete' : 'network',
        'request connection closed early'));
    });
    // A wall-clock deadline covers waiting for a socket, headers and body bytes.
    // request.setTimeout() alone reports socket inactivity and does not destroy it.
    timer = setTimeout(() => {
      finish(new ProbeError('timeout', 'HTTP request exceeded its deadline'));
      req.destroy();
    }, timeoutMs);
    req.end();
  });
}

import { createServer } from 'node:http';
import { planRoute } from '../23-url-parsing-and-routing/router.js';

export const MAX_BODY_BYTES = 256;

export class BodyError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'BodyError';
    this.status = status;
  }
}

// IncomingMessage is a byte stream. Its data events do not align with JSON tokens.
export function readJsonBody(request, maxBytes = MAX_BODY_BYTES) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new RangeError('maxBytes must be a positive safe integer');
  }
  return new Promise((resolve, reject) => {
    let length = 0;
    const chunks = [];
    let settled = false;

    function cleanup() {
      request.off('data', onData);
      request.off('end', onEnd);
      request.off('error', onError);
      request.off('close', onClose);
    }
    function finish(error, value) {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve(value);
    }
    function onData(chunk) {
      length += chunk.length;
      if (length > maxBytes) {
        request.pause();
        finish(new BodyError(413, 'request body too large'));
        return;
      }
      chunks.push(chunk);
    }
    function onEnd() {
      if (!request.complete) {
        finish(new BodyError(400, 'incomplete request body'));
        return;
      }
      try {
        const text = new TextDecoder('utf-8', { fatal: true })
          .decode(Buffer.concat(chunks, length));
        const value = JSON.parse(text);
        if (value === null || typeof value !== 'object' || Array.isArray(value)) {
          throw new SyntaxError('expected a JSON object');
        }
        finish(null, value);
      } catch {
        finish(new BodyError(400, 'invalid JSON object'));
      }
    }
    function onError(error) {
      finish(request.complete ? error : new BodyError(400, 'request interrupted'));
    }
    function onClose() {
      if (!request.complete) finish(new BodyError(400, 'request interrupted'));
    }
    request.on('data', onData);
    request.once('end', onEnd);
    request.once('error', onError);
    request.once('close', onClose);
  });
}

function sendJson(response, status, value, close = false) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...(close ? { Connection: 'close' } : {}),
  });
  response.end(body);
}

function isJsonType(value) {
  return typeof value === 'string' &&
    /^application\/json\s*(?:;\s*charset=utf-8\s*)?$/i.test(value);
}

export function createBodyServer() {
  return createServer(async (request, response) => {
    if (request.method !== 'POST' || request.url !== '/tickets') {
      const plan = planRoute({ method: request.method, target: request.url });
      // Chapter 23 knows only GET and HEAD, but this server also accepts POST here.
      if (plan.status === 405 && request.url === '/tickets') {
        plan.headers.Allow = 'GET, HEAD, POST';
      }
      response.writeHead(plan.status, plan.headers);
      response.end(plan.body);
      return;
    }
    if (!isJsonType(request.headers['content-type'])) {
      sendJson(response, 415, { error: 'expected application/json' }, true);
      return;
    }

    try {
      const body = await readJsonBody(request);
      if (Object.keys(body).length !== 1 || typeof body.title !== 'string' ||
          body.title.trim().length < 1 || body.title.length > 80) {
        sendJson(response, 400, { error: 'expected a nonempty title (max 80 characters)' });
        return;
      }
      // A receipt, not persistent ticket creation: storage comes later.
      sendJson(response, 201, { id: 'T-draft', title: body.title });
    } catch (error) {
      if (response.destroyed || !request.complete && request.destroyed) return;
      const status = error instanceof BodyError ? error.status : 500;
      sendJson(response, status, { error: status === 500 ? 'internal error' : error.message }, true);
      // On early rejection, do not keep an unread request alive on this socket.
      if (!request.complete) response.once('finish', () => request.destroy());
    }
  });
}

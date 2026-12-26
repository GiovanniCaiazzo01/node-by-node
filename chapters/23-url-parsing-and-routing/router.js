import { createServer } from 'node:http';
import { planTicketReply } from '../21-http-requests-and-responses/solution.js';

const TICKETS = Object.freeze([{ id: 'T-42', status: 'open' }]);
const JSON_TYPE = 'application/json; charset=utf-8';

function jsonReply(status, value, method, extra = {}) {
  const text = JSON.stringify(value);
  return {
    status,
    headers: {
      'Content-Type': JSON_TYPE,
      'Content-Length': String(Buffer.byteLength(text, 'utf8')),
      'Cache-Control': 'no-store',
      ...extra,
    },
    body: method === 'HEAD' ? '' : text,
  };
}

function badRequest(method) {
  return jsonReply(400, { error: 'invalid request target' }, method);
}

// The example accepts origin-form request targets only, not proxy-style absolute URLs.
export function planRoute({ method, target }) {
  if (typeof method !== 'string' || method.length === 0 ||
      typeof target !== 'string' || target.length === 0) {
    throw new TypeError('method and target must be nonempty strings');
  }

  if (!target.startsWith('/') || target.startsWith('//') ||
      /[#\\\u0000-\u001f\u007f]/.test(target) ||
      /%(?![0-9a-fA-F]{2})/.test(target)) {
    return badRequest(method);
  }

  const rawPath = target.split('?', 1)[0];
  let segments;
  try {
    segments = rawPath.split('/').map(decodeURIComponent);
  } catch {
    return badRequest(method);
  }
  if (segments.some((segment) => segment === '.' || segment === '..' ||
      segment.includes('/') || segment.includes('\\') ||
      /[\u0000-\u001f\u007f]/.test(segment))) {
    return badRequest(method);
  }

  // A fixed base is solely for parsing. Do not use an unvalidated Host header.
  const params = new URL(target, 'http://example.invalid').searchParams;
  const isHealth = segments.length === 2 && segments[1] === 'health';
  const isList = segments.length === 2 && segments[1] === 'tickets';
  const isItem = segments.length === 3 && segments[1] === 'tickets' &&
    /^T-[0-9]{1,6}$/.test(segments[2]);

  if (!isHealth && !isList && !isItem) {
    return jsonReply(404, { error: 'not found' }, method);
  }
  if (method !== 'GET' && method !== 'HEAD') {
    return jsonReply(405, { error: 'method not allowed' }, method, {
      Allow: 'GET, HEAD',
    });
  }
  if (!isList && params.size > 0) return badRequest(method);

  if (isHealth) {
    return planTicketReply({ method, path: '/health' });
  }
  if (isItem) {
    return planTicketReply({ method, path: `/tickets/${segments[2]}` });
  }

  // Each query key must be known and occur at most once.
  if ([...params.keys()].some((key) => key !== 'status') ||
      params.getAll('status').length > 1) {
    return badRequest(method);
  }
  const status = params.get('status');
  if (status !== null && status !== 'open' && status !== 'resolved') {
    return badRequest(method);
  }
  const ids = TICKETS.filter((ticket) => status === null || ticket.status === status)
    .map((ticket) => ticket.id);
  return jsonReply(200, { ids }, method);
}

export function createRouterServer() {
  return createServer((request, response) => {
    const plan = planRoute({ method: request.method, target: request.url });
    response.writeHead(plan.status, plan.headers);
    response.end(plan.body);
  });
}

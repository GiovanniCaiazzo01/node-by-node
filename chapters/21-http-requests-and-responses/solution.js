// A response plan, not a network server. Chapter 22 will send these values.
const TICKET = Object.freeze({
  id: 'T-42',
  title: 'Café access',
  status: 'open',
});

const JSON_TYPE = 'application/json; charset=utf-8';
const ALLOW = 'GET, HEAD';

function jsonReply(status, value, method, extraHeaders = {}) {
  const representation = JSON.stringify(value);
  const headers = {
    'Content-Type': JSON_TYPE,
    'Content-Length': String(Buffer.byteLength(representation, 'utf8')),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  };
  return { status, headers, body: method === 'HEAD' ? '' : representation };
}

export function planTicketReply(request) {
  if (request === null || typeof request !== 'object' ||
      typeof request.method !== 'string' || request.method.length === 0 ||
      typeof request.path !== 'string' || request.path.length === 0) {
    throw new TypeError('request must have nonempty method and path strings');
  }

  const { method, path } = request;
  if (path !== '/health' && path !== '/tickets/T-42') {
    return jsonReply(404, { error: 'not found' }, method);
  }

  if (method !== 'GET' && method !== 'HEAD') {
    return jsonReply(405, { error: 'method not allowed' }, method, {
      Allow: ALLOW,
    });
  }

  if (path === '/health') {
    // RFC 9110: 204 carries no content, Content-Type or Content-Length.
    return { status: 204, headers: { 'Cache-Control': 'no-store' }, body: '' };
  }

  return jsonReply(200, TICKET, method);
}

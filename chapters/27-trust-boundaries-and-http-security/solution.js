import { createServer } from 'node:http';

export const TRUSTED_ORIGIN = 'https://desk.example';
const TICKETS = JSON.stringify([{ id: 'T-42', title: 'Café access' }]);
const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

// Count raw fields instead of assuming duplicate security-sensitive fields
// have a predictable representation in request.headers.
function singleHeader(request, name) {
  const values = [];
  for (let i = 0; i < request.rawHeaders.length; i += 2) {
    if (request.rawHeaders[i].toLowerCase() === name) {
      values.push(request.rawHeaders[i + 1]);
    }
  }
  return { valid: values.length < 2, value: values[0] };
}

function respond(response, status, method, extra = {}, payload = null) {
  const headers = { ...SECURITY_HEADERS, ...extra };
  if (status === 204) {
    response.writeHead(status, headers);
    response.end();
    return;
  }
  const body = JSON.stringify(payload);
  headers['Content-Type'] = 'application/json; charset=utf-8';
  headers['Content-Length'] = Buffer.byteLength(body);
  response.writeHead(status, headers);
  response.end(method === 'HEAD' ? undefined : body);
}

export function createSecurityServer() {
  return createServer({
    maxHeaderSize: 1024,
    headersTimeout: 10_000,
    requestTimeout: 10_000,
    connectionsCheckingInterval: 1_000,
  }, (request, response) => {
    const origin = singleHeader(request, 'origin');
    const requestedMethod = singleHeader(request, 'access-control-request-method');
    const requestedHeaders = singleHeader(request, 'access-control-request-headers');
    const isPreflight = request.method === 'OPTIONS' && request.url === '/tickets';
    const vary = isPreflight
      ? 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'
      : 'Origin';
    const base = { Vary: vary };

    if (!origin.valid || !requestedMethod.valid || !requestedHeaders.valid) {
      respond(response, 400, request.method, base, { error: 'duplicate request header' });
      return;
    }

    const trusted = origin.value === TRUSTED_ORIGIN;
    if (isPreflight) {
      // One allowed method and one allowed custom header.
      const labels = requestedHeaders.value === undefined ? []
        : requestedHeaders.value.split(',').map((name) => name.trim().toLowerCase());
      const headersOk = labels.every((name) => name === 'x-client-label');
      if (!trusted || requestedMethod.value !== 'GET' || !headersOk) {
        respond(response, 403, request.method, base, { error: 'preflight not allowed' });
        return;
      }
      respond(response, 204, request.method, {
        ...base,
        'Access-Control-Allow-Origin': TRUSTED_ORIGIN,
        'Access-Control-Allow-Methods': 'GET',
        'Access-Control-Allow-Headers': 'X-Client-Label',
      });
      return;
    }

    const cors = trusted ? { 'Access-Control-Allow-Origin': TRUSTED_ORIGIN } : {};
    const headers = { ...base, ...cors };
    if (request.url !== '/tickets') {
      respond(response, 404, request.method, headers, { error: 'not found' });
    } else if (request.method !== 'GET' && request.method !== 'HEAD') {
      respond(response, 405, request.method,
        { ...headers, Allow: 'GET, HEAD, OPTIONS' }, { error: 'method not allowed' });
    } else {
      respond(response, 200, request.method, headers, JSON.parse(TICKETS));
    }
  });
}

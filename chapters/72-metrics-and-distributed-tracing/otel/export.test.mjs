import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { createServer, get as httpGet } from 'node:http';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('./service.mjs', import.meta.url));
const forgedTraceId = '4bf92f3577b34da6a3ce929d0e0e4736';
const forged = `00-${forgedTraceId}-00f067aa0ba902b7-01`;

async function waitFor(read, description) {
  for (let i = 0; i < 250; i++) {
    const result = read();
    if (result) return result;
    await delay(20);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

function attributes(items) {
  return Object.fromEntries(items.map(({ key, value }) => [key, value.stringValue ?? Number(value.intValue)]));
}

async function startDrill(t) {
  const children = [];
  const packets = { '/v1/traces': [], '/v1/metrics': [] };
  // A local sink for the real OTLP HTTP/JSON payload, with no backend or credentials.
  const server = createServer(async (request, response) => {
    const received = packets[request.url];
    if (request.method !== 'POST' || !Array.isArray(received)) return response.writeHead(404).end();
    try {
      request.setEncoding('utf8');
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 64_000) throw new Error('OTLP fixture size limit');
      }
      received.push(JSON.parse(body));
      response.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    } catch {
      response.writeHead(400).end();
    }
  });
  server.listen(0, '127.0.0.1');
  const closeReceiver = async () => {
    if (!server.listening) return;
    const closed = new Promise(resolve => server.close(resolve));
    server.closeAllConnections();
    await closed;
  };
  t.after(async () => {
    try {
      const stops = await Promise.allSettled(children.map(child => child.stop()));
      for (const result of stops) if (result.status === 'rejected') throw result.reason;
    } finally {
      await closeReceiver();
    }
  });
  await once(server, 'listening');
  const { port } = server.address();

  async function start(service, lookupPort = '', mode = '') {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('OTEL_')));
    // Keep the child lookup and OTLP requests on loopback even with a configured proxy.
    env.NO_PROXY = env.no_proxy = '127.0.0.1';
    const child = fork(fixture, [service, String(port), String(lookupPort), mode], {
      env, execArgv: [], stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    });
    const messages = [];
    let stderr = '';
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    child.on('message', message => messages.push(message));
    const exited = once(child, 'exit');
    exited.catch(() => {});
    let stopped;
    async function stop() {
      if (stopped) return stopped;
      stopped = (async () => {
        if (child.connected) child.send('stop', () => {});
        const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
        try {
          const [code, signal] = await exited;
          assert.deepEqual([code, signal], [0, null], `${service}: ${stderr}`);
        } finally {
          clearTimeout(timer);
        }
      })();
      return stopped;
    }
    children.push({ stop });
    const ready = await waitFor(() => {
      if (child.exitCode !== null || child.signalCode) throw new Error(`${service} exited early: ${stderr}`);
      return messages.find(message => message.type === 'ready');
    }, `${service} readiness`);
    return { port: ready.port, pid: child.pid, messages, stop };
  }

  function spans(service) {
    return packets['/v1/traces'].flatMap(packet => packet.resourceSpans).flatMap(resource => {
      const labels = attributes(resource.resource.attributes);
      if (labels['service.name'] !== service) return [];
      return resource.scopeSpans.flatMap(scope => scope.spans.map(span => ({ ...span, pid: labels['process.pid'] })));
    });
  }

  function points(name) {
    return packets['/v1/metrics'].flatMap(packet => packet.resourceMetrics).reverse()
      .filter(resource => attributes(resource.resource.attributes)['service.name'] === 'api')
      .flatMap(resource => resource.scopeMetrics.flatMap(scope => scope.metrics)).find(metric => metric.name === name);
  }

  const lookup = await start('lookup');
  const api = await start('api', lookup.port);
  return { lookup, api, start, spans, points, closeReceiver };
}

async function get(port, path, traceparent) {
  const response = await new Promise((resolve, reject) => {
    httpGet({
      host: '127.0.0.1', port, path, agent: false,
      headers: traceparent ? { traceparent } : {}, signal: AbortSignal.timeout(3000),
    }, resolve).once('error', reject);
  });
  response.setEncoding('utf8');
  let body = '';
  for await (const chunk of response) body += chunk;
  return { status: response.statusCode, body: JSON.parse(body) };
}

test('OTLP exports link spans across processes and count bounded route series', async t => {
  const drill = await startDrill(t);
  const { api, lookup } = drill;
  assert.notEqual(api.pid, lookup.pid);
  assert.deepEqual(await get(api.port, '/tickets/901', forged), { status: 200, body: { ticketFound: true } });
  assert.equal((await get(api.port, '/tickets/902', 'malformed')).status, 200);
  assert.equal((await get(api.port, '/unknown-example')).status, 404);
  assert.equal((await get(lookup.port, '/lookup', 'malformed')).status, 200);

  const apiSpans = await waitFor(() => drill.spans('api').length === 3 && drill.spans('api'), 'three API spans');
  const lookupSpans = await waitFor(() => drill.spans('lookup').length === 3 && drill.spans('lookup'), 'three lookup spans');
  const roots = apiSpans.filter(span => span.name === 'GET /tickets/:id');
  assert.equal(roots.length, 2);
  assert.equal(new Set(roots.map(root => root.traceId)).size, 2);
  assert.ok(apiSpans.every(root => !root.parentSpanId && root.traceId !== forgedTraceId && root.pid === api.pid));
  assert.ok(lookupSpans.every(span => span.pid === lookup.pid));
  for (const root of roots) {
    assert.equal(lookupSpans.filter(span => span.traceId === root.traceId && span.parentSpanId === root.spanId).length, 1);
  }
  const invalid = lookupSpans.filter(span => !span.parentSpanId);
  assert.equal(invalid.length, 1);
  assert.ok(apiSpans.every(span => span.traceId !== invalid[0].traceId));

  const expected = [['/tickets/:id', '2xx', 2], ['other', '4xx', 1]];
  const series = (points, value) => points?.map(point => {
    const labels = attributes(point.attributes);
    assert.deepEqual(Object.keys(labels).sort(), ['route', 'statusClass']);
    return [labels.route, labels.statusClass, Number(value(point))];
  }).sort();
  await waitFor(() => {
    const counts = series(drill.points('desk.requests')?.sum.dataPoints, point => point.asInt ?? point.asDouble);
    const durations = series(drill.points('desk.request.duration')?.histogram.dataPoints, point => {
      assert.equal(point.bucketCounts.reduce((sum, count) => sum + Number(count), 0), Number(point.count));
      return point.count;
    });
    return JSON.stringify(counts) === JSON.stringify(expected) && JSON.stringify(durations) === JSON.stringify(expected);
  }, 'counters and histogram with the same bounded route labels');

  const withoutPropagation = await drill.start('api', lookup.port, 'omit');
  assert.equal((await get(withoutPropagation.port, '/tickets/903')).status, 200);
  const unlinked = await waitFor(() => drill.spans('lookup').filter(span => !span.parentSpanId).find(span =>
    span.spanId !== invalid[0].spanId), 'new unrelated lookup root');
  const request = await waitFor(() => drill.spans('api').find(span => span.pid === withoutPropagation.pid), 'API span without forwarding');
  assert.notEqual(unlinked.traceId, request.traceId);
  t.diagnostic('Two exported API traces link to lookup spans. Without the header, the lookup starts a new trace.');
  t.diagnostic('The exported counter and histogram each contain /tickets/:id with two observations and other with one.');
});

test('a stopped lookup returns 502 and exports an error span', async t => {
  const { api, lookup, spans, points } = await startDrill(t);
  await lookup.stop();
  assert.deepEqual(await get(api.port, '/tickets/901'), { status: 502, body: { ticketFound: false } });
  const span = await waitFor(() => spans('api')[0], 'API failure span');
  assert.equal(span.status.code, 2); // OTLP STATUS_CODE_ERROR
  assert.equal(attributes(span.attributes)['http.response.status_code'], 502);
  assert.equal(attributes(span.attributes)['error.type'], 'lookup_unavailable');
  assert.deepEqual(spans('lookup'), []);
  const [point] = await waitFor(() => points('desk.requests')?.sum.dataPoints, 'the API error counter');
  assert.deepEqual(attributes(point.attributes), { route: '/tickets/:id', statusClass: '5xx' });
  assert.equal(Number(point.asInt ?? point.asDouble), 1);
});

test('requests still succeed after the OTLP receiver stops', async t => {
  const { api, lookup, spans, closeReceiver } = await startDrill(t);
  assert.equal((await get(api.port, '/tickets/901')).status, 200);
  await waitFor(() => spans('api').length === 1 && spans('lookup').length === 1, 'exports before the receiver stops');
  await closeReceiver();
  assert.deepEqual(await get(api.port, '/tickets/902'), { status: 200, body: { ticketFound: true } });
  for (const child of [api, lookup]) {
    await waitFor(() => child.messages.find(message => message.type === 'sdk-error' &&
      (message.code === 'ECONNREFUSED' || message.message?.includes('ECONNREFUSED'))), 'a real export connection refusal');
  }
});

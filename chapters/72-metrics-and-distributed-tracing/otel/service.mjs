import { createServer } from 'node:http';
import { performance } from 'node:perf_hooks';
import { context, metrics, propagation, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';
import { setGlobalErrorHandler, W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { startNodeSdk } from '@opentelemetry/sdk-node';
import { SimpleSpanProcessor } from '@opentelemetry/sdk-trace';

const [service, otlpPort, lookupPort, propagationMode] = process.argv.slice(2);
if (!process.connected || !['api', 'lookup'].includes(service) || !/^\d{1,5}$/.test(otlpPort) ||
    (service === 'api' && !/^\d{1,5}$/.test(lookupPort))) {
  throw new Error('Run npm test to start this service with the local OTLP drill');
}
const otlpUrl = `http://127.0.0.1:${otlpPort}`;

// The child-process channel carries readiness and diagnostics only.
setGlobalErrorHandler(error => {
  if (process.connected) process.send({ type: 'sdk-error', code: error.code, message: error.message });
});

const sdk = startNodeSdk({
  resourceAttributes: { 'service.name': service, 'process.pid': process.pid },
  resourceDetectors: [],
  propagators: [new W3CTraceContextPropagator()],
  spanProcessors: [new SimpleSpanProcessor({
    exporter: new OTLPTraceExporter({ url: `${otlpUrl}/v1/traces`, timeoutMillis: 1000 }),
  })],
  metricReaders: [new PeriodicExportingMetricReader({
    exporter: new OTLPMetricExporter({ url: `${otlpUrl}/v1/metrics`, timeoutMillis: 350 }),
    exportIntervalMillis: 500,
    exportTimeoutMillis: 400,
  })],
  logRecordProcessors: [],
});

const tracer = trace.getTracer('node-by-node.ch72');
const meter = metrics.getMeter('node-by-node.ch72');
const requests = meter.createCounter('desk.requests', { description: 'Completed API requests' });
const duration = meter.createHistogram('desk.request.duration', { unit: 'ms' });

function lookup(request, response) {
  if (request.method !== 'GET' || request.url !== '/lookup') {
    response.writeHead(404).end();
    return;
  }
  // The private listener accepts valid trace context from the API.
  const parent = propagation.extract(ROOT_CONTEXT, request.headers);
  tracer.startActiveSpan('GET /lookup', { kind: SpanKind.SERVER }, parent, span => {
    response.writeHead(200, { 'content-type': 'application/json' }).end('{"found":true}');
    span.setAttribute('http.response.status_code', 200);
    span.end();
  });
}

async function api(request, response) {
  const started = performance.now();
  const path = request.url ?? '';
  const matched = request.method === 'GET' && path.length <= 2048 && /^\/tickets\/[1-9][0-9]*$/.test(path);
  const route = matched ? '/tickets/:id' : 'other';
  // Start a local root at the public listener even when a caller supplies a valid header.
  await tracer.startActiveSpan(matched ? 'GET /tickets/:id' : 'unmatched request', {
    kind: SpanKind.SERVER,
  }, ROOT_CONTEXT, async span => {
    let status = 404;
    try {
      if (matched) {
        const headers = {};
        if (propagationMode !== 'omit') propagation.inject(context.active(), headers);
        const downstream = await fetch(`http://127.0.0.1:${lookupPort}/lookup`, {
          headers, signal: AbortSignal.timeout(1500),
        });
        const body = await downstream.json();
        if (!downstream.ok || body.found !== true) throw new Error('Lookup failed');
        status = 200;
      }
    } catch {
      status = 502;
      span.setStatus({ code: SpanStatusCode.ERROR });
      span.setAttribute('error.type', 'lookup_unavailable');
    }

    response.writeHead(status, { 'content-type': 'application/json' })
      .end(JSON.stringify({ ticketFound: status === 200 }));

    // Only bounded values become attributes. No export is awaited by the handler.
    try {
      span.setAttribute('http.response.status_code', status);
      if (matched) span.setAttribute('http.route', route);
      const labels = { route, statusClass: `${Math.floor(status / 100)}xx` };
      requests.add(1, labels);
      duration.record(performance.now() - started, labels);
    } finally {
      span.end();
    }
  });
}

const server = createServer(service === 'lookup' ? lookup : (request, response) => {
  void api(request, response).catch(error => {
    console.error(error.message);
    if (!response.headersSent) response.writeHead(500);
    if (!response.writableEnded) response.end();
  });
});
server.listen(0, '127.0.0.1', () => process.send?.({ type: 'ready', port: server.address().port }));

async function stop() {
  const closed = new Promise(resolve => server.close(resolve));
  server.closeAllConnections();
  await closed;
  await sdk.shutdown();
}

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  void stop().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  }).finally(() => {
    if (process.connected) process.disconnect();
  });
}
process.on('message', message => { if (message === 'stop') shutdown(); });
process.on('disconnect', shutdown);

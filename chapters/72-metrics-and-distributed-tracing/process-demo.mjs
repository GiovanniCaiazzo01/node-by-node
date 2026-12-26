import { fork } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createTraceRecorder } from './trace.mjs';

const FORGED = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';

// Wait for evidence, rather than assuming an HTTP response and an IPC span
// arrive in a particular order. Time out if a child cannot start or reply.
function until(notices, child, predicate, description) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error(`Timed out waiting for ${description}`)), 3500);
    function onNotice() { if (predicate()) finish(); }
    function onExit() { finish(new Error(`Lookup process exited before ${description}`)); }
    function onError(error) { finish(error); }
    function finish(error) {
      clearTimeout(timer);
      notices.off('received', onNotice);
      child.off('exit', onExit);
      child.off('error', onError);
      if (error) reject(error); else resolve();
    }
    notices.on('received', onNotice);
    child.on('exit', onExit);
    child.on('error', onError);
    onNotice();
  });
}

export async function runProcessDemo({ forwardTraceparent = true, lookupOffline = false } = {}) {
  if (typeof forwardTraceparent !== 'boolean') throw new TypeError('forwardTraceparent must be boolean');
  if (typeof lookupOffline !== 'boolean') throw new TypeError('lookupOffline must be boolean');
  const child = fork(fileURLToPath(new URL('./lookup-process.mjs', import.meta.url)), [], {
    stdio: ['ignore', 'ignore', 'inherit', 'ipc']
  });
  const inbox = [];
  const notices = new EventEmitter();
  child.on('message', message => { inbox.push(message); notices.emit('received'); });
  const apiSpans = [];
  const tracer = createTraceRecorder({ write: span => {
    apiSpans.push({ service: 'api', pid: process.pid, span });
    notices.emit('received');
  } });
  let api;
  try {
    await until(notices, child, () => inbox.some(message => message.type === 'ready'), 'lookup readiness');
    const ready = inbox.find(message => message.type === 'ready');
    const lookupUrl = `http://127.0.0.1:${ready.port}/lookup`;
    if (lookupOffline) {
      // Close the actual child listener before making HTTP requests.
      const stopped = new Promise((resolve, reject) => {
        child.once('exit', resolve);
        child.once('error', reject);
      });
      child.send({ type: 'stop' });
      await stopped;
    }
    api = createServer((request, response) => {
      // Public-client trace IDs are deliberately not trusted as parents.
      void tracer.runSpan('api.ticket', async () => {
        if (request.method !== 'GET' || !/^\/tickets\/[1-9][0-9]*$/.test(request.url ?? '')) {
          response.writeHead(404).end();
          return;
        }
        try {
          const headers = forwardTraceparent
            ? { traceparent: tracer.currentTraceparent() }
            : {};
          const downstream = await fetch(lookupUrl, { headers, signal: AbortSignal.timeout(1500) });
          if (!downstream.ok || (await downstream.text()) !== '{"found":true}') throw new Error('bad lookup');
          response.writeHead(200, { 'content-type': 'application/json' });
          response.end('{"ticketFound":true}');
        } catch (error) {
          response.writeHead(502).end();
          // Reply to the caller, then let the tracer observe the failed lookup.
          throw error;
        }
      }).catch(() => {
        if (response.writableEnded) return;
        if (!response.headersSent) response.writeHead(500);
        response.end();
      });
    });
    api.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { api.once('listening', resolve); api.once('error', reject); });
    const origin = `http://127.0.0.1:${api.address().port}`;
    const responses = await Promise.all([
      fetch(`${origin}/tickets/1`, { headers: { traceparent: FORGED } }),
      fetch(`${origin}/tickets/2`)
    ]);
    const statuses = responses.map(response => response.status);
    await Promise.all(responses.map(response => response.text()));
    let malformedStatus = null;
    if (!lookupOffline) {
      await until(notices, child, () => inbox.filter(message => message.type === 'span').length === 2, 'two downstream spans');
      // Direct call without a valid parent: a different process creates a fresh root.
      const malformed = await fetch(lookupUrl, { headers: { traceparent: 'malformed' } });
      await malformed.arrayBuffer();
      malformedStatus = malformed.status;
      await until(notices, child, () => inbox.filter(message => message.type === 'span').length === 3, 'invalid-header span');
    }
    await until(notices, child, () => apiSpans.length === 2, 'two API spans');
    // The process boundary is genuine: only the HTTP header can join these spans.
    const lookupSpans = inbox.filter(message => message.type === 'span').map(({ service, pid, span }) => ({ service, pid, span }));
    return { statuses, malformedStatus, apiSpans, lookupSpans,
      parentPid: process.pid, childPid: ready.pid, forgedTraceId: FORGED.split('-')[1], forwardTraceparent, lookupOffline };
  } finally {
    if (api?.listening) {
      api.closeAllConnections();
      await new Promise(resolve => api.close(resolve));
    }
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      if (child.connected) child.send({ type: 'stop' });
      let timer;
      await Promise.race([exited, new Promise(resolve => {
        timer = setTimeout(() => { child.kill(); resolve(); }, 1500);
      })]);
      clearTimeout(timer);
      await exited;
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const mode = process.argv[2];
  if (process.argv.length > 3 || (mode && !['--omit-traceparent', '--lookup-offline'].includes(mode))) {
    console.error('Usage: node process-demo.mjs [--omit-traceparent|--lookup-offline]');
    process.exitCode = 2;
  } else {
    const forwardTraceparent = mode !== '--omit-traceparent';
    const lookupOffline = mode === '--lookup-offline';
    try {
      const result = await runProcessDemo({ forwardTraceparent, lookupOffline });
      const roots = result.apiSpans.map(item => item.span);
      console.log(`HTTP statuses: ${result.statuses.join(', ')}`);
      console.log(`separate OS processes: ${result.childPid !== result.parentPid}`);
      if (lookupOffline) {
        console.log(`downstream spans: ${result.lookupSpans.length}`);
        console.log(`failed API spans: ${roots.filter(span => span.status === 'error').length}`);
      } else {
        const children = result.lookupSpans.slice(0, 2).map(item => item.span);
        const linked = children.every(child => roots.some(root => root.traceId === child.traceId && root.spanId === child.parentSpanId));
        console.log(`downstream spans linked to API parents: ${linked}`);
        console.log(`invalid remote parent started new root: ${result.lookupSpans[2].span.parentSpanId === null}`);
      }
    } catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}

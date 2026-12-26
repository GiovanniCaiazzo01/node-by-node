import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const ZERO_TRACE = '0'.repeat(32);
const ZERO_SPAN = '0'.repeat(16);
const HEADER_V00 = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;

// A deliberately small parser: unsupported versions restart the local trace.
export function parseTraceparent(header) {
  if (typeof header !== 'string') return null;
  const match = HEADER_V00.exec(header);
  if (!match || match[1] === ZERO_TRACE || match[2] === ZERO_SPAN) return null;
  return { traceId: match[1], spanId: match[2], flags: match[3] };
}

function newId(size) {
  let id;
  do { id = randomBytes(size).toString('hex'); } while (/^0+$/.test(id));
  return id;
}

export function createTraceRecorder({ write = () => {} } = {}) {
  if (typeof write !== 'function') throw new TypeError('write must be a function');
  const scope = new AsyncLocalStorage();

  function currentTraceparent() {
    const current = scope.getStore();
    return current ? `00-${current.traceId}-${current.spanId}-${current.flags}` : null;
  }

  function runSpan(name, operation, { incomingTraceparent } = {}) {
    if (typeof name !== 'string' || !/^[a-z][a-z0-9._-]{0,63}$/.test(name)) {
      throw new TypeError('name must be a fixed application operation');
    }
    if (typeof operation !== 'function') throw new TypeError('operation must be a function');
    // An explicit remote parent takes precedence only at a receiving boundary.
    const parent = incomingTraceparent === undefined
      ? scope.getStore() ?? null
      : parseTraceparent(incomingTraceparent);
    const context = {
      traceId: parent?.traceId ?? newId(16),
      spanId: newId(8),
      parentSpanId: parent?.spanId ?? null,
      // Version 00 defines only the least significant (sampled) bit. Clear
      // the remaining reserved bits before propagating a child context.
      flags: parent ? (Number.parseInt(parent.flags, 16) & 1 ? '01' : '00') : '01'
    };
    const started = performance.now();

    return scope.run(context, async () => {
      let status = 'ok';
      try {
        return await operation();
      } catch (error) {
        status = 'error';
        throw error;
      } finally {
        // Recording is best-effort: a broken observer must not change the work's result.
        // The teaching recorder does not wait for asynchronous delivery or retry it.
        try {
          const result = write({ name, ...context, status, durationMs: performance.now() - started });
          if (result && typeof result.then === 'function') {
            void Promise.resolve(result).catch(() => {});
          }
        } catch {
          // Preserve both successful values and the original application error.
        }
      }
    });
  }

  return { runSpan, currentTraceparent };
}

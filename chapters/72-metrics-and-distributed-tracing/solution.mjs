// Lab reference: one bounded request counter and duration distribution.
const BOUNDS_MS = Object.freeze([5, 20, 100, 500]);

function routeLabel(method, path) {
  // A long untrusted request target is still one 'other' observation.
  // Do not let the metrics layer fail the request or scan an unbounded path.
  if (path.length > 2048) return 'other';
  if (method === 'GET' && /^\/tickets\/[1-9][0-9]*$/.test(path)) return 'GET /tickets/:id';
  if (method === 'POST' && path === '/tickets') return 'POST /tickets';
  return 'other';
}

export function createRequestMetrics() {
  const groups = new Map();
  function record({ method, path, statusCode, durationMs }) {
    if (typeof method !== 'string' || typeof path !== 'string') {
      throw new TypeError('method and path must be strings');
    }
    if (!Number.isInteger(statusCode) || statusCode < 100 || statusCode > 599) {
      throw new TypeError('invalid HTTP status code');
    }
    if (!Number.isFinite(durationMs) || durationMs < 0) {
      throw new TypeError('durationMs must be a finite nonnegative number');
    }
    const route = routeLabel(method, path);
    const statusClass = `${Math.floor(statusCode / 100)}xx`;
    const key = `${route}|${statusClass}`;
    let group = groups.get(key);
    if (!group) {
      group = { route, statusClass, count: 0, sumMs: 0, buckets: [0, 0, 0, 0, 0] };
      groups.set(key, group);
    }
    group.count++;
    group.sumMs += durationMs;
    const bucket = BOUNDS_MS.findIndex(bound => durationMs <= bound);
    group.buckets[bucket === -1 ? BOUNDS_MS.length : bucket]++;
  }
  function snapshot() {
    return {
      boundariesMs: [...BOUNDS_MS],
      series: [...groups.values()].sort((a, b) => `${a.route}|${a.statusClass}`.localeCompare(`${b.route}|${b.statusClass}`))
        .map(({ route, statusClass, count, sumMs, buckets }) => ({ route, statusClass, count, sumMs, buckets: [...buckets] }))
    };
  }
  return { record, snapshot };
}

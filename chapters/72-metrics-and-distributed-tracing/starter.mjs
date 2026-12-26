// Start here: this version creates a separate time series for every raw URL.
// That seems convenient until each ticket ID adds another label combination.
export function createRequestMetrics() {
  const groups = new Map();
  return {
    record({ method, path, statusCode, durationMs }) {
      const route = `${method} ${path}`;
      const statusClass = `${Math.floor(statusCode / 100)}xx`;
      const key = `${route}|${statusClass}`;
      const group = groups.get(key) ?? { route, statusClass, count: 0, sumMs: 0, buckets: [0, 0, 0, 0, 0] };
      group.count++;
      group.sumMs += durationMs;
      const index = [5, 20, 100, 500].findIndex(upper => durationMs <= upper);
      group.buckets[index === -1 ? 4 : index]++;
      groups.set(key, group);
    },
    snapshot() { return { boundariesMs: [5, 20, 100, 500], series: [...groups.values()] }; }
  };
}

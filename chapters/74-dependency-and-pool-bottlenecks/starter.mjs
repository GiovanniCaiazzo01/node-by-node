// Deliberately broken: fix the reporting contract in this file.
export function summarizePressure(attempts) {
  const completed = attempts.filter(x => x.outcome !== 'overloaded');
  const sort = key => completed.map(key).sort((a, b) => a - b).at(-1) ?? null;
  return {
    offered: completed.length, completed: completed.length,
    successes: completed.filter(x => x.outcome === 'ok').length,
    failures: completed.filter(x => x.outcome === 'failed').length,
    overloads: 0,
    p95QueueMs: sort(x => x.queueMs),
    p95ServiceMs: sort(x => x.serviceMs),
    p95TotalMs: sort(x => x.serviceMs),
  };
}

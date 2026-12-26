const phases = new Set(['serving', 'draining']);
const routes = new Set(['live', 'ready', 'ticket']);

// Return the response policy; running ticket work is a separate decision.
export function routeDecision({ phase, route } = {}) {
  if (!phases.has(phase) || !routes.has(route)) {
    throw new RangeError('expected serving/draining and live/ready/ticket');
  }
  if (route === 'live') return { status: 200, admit: false };
  if (route === 'ready') {
    return { status: phase === 'serving' ? 200 : 503, admit: false };
  }
  return { status: phase === 'serving' ? 200 : 503, admit: phase === 'serving' };
}

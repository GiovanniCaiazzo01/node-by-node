// This starter reports unready, but still admits new ticket work during drain.
export function routeDecision({ phase, route } = {}) {
  if (!['serving', 'draining'].includes(phase) ||
      !['live', 'ready', 'ticket'].includes(route)) {
    throw new RangeError('invalid phase or route');
  }
  if (route === 'live') return { status: 200, admit: false };
  if (route === 'ready') {
    return { status: phase === 'serving' ? 200 : 503, admit: false };
  }
  return { status: 200, admit: true }; // BUG: draining admits a new write
}

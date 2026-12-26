// The clock is injectable so cooldown and single-probe behavior are testable.
export function decideAttempt({ phase, now, openedAt, cooldownMs, probeActive }) {
  if (!['closed', 'open', 'half-open'].includes(phase)) {
    throw new TypeError('unknown circuit phase');
  }
  if (!Number.isFinite(now) || !Number.isFinite(openedAt) ||
      !Number.isFinite(cooldownMs) || cooldownMs <= 0 ||
      typeof probeActive !== 'boolean') {
    throw new TypeError('invalid circuit snapshot');
  }
  if (phase === 'closed') return { allow: true, probe: false };
  if (phase === 'half-open') return { allow: false, probe: false };
  if (now - openedAt < cooldownMs) return { allow: false, probe: false };
  return { allow: !probeActive, probe: !probeActive };
}

export function createCircuit({ failuresToOpen = 2, cooldownMs = 200, now = () => performance.now() } = {}) {
  if (!Number.isSafeInteger(failuresToOpen) || failuresToOpen < 1 ||
      !Number.isFinite(cooldownMs) || cooldownMs <= 0 || typeof now !== 'function') {
    throw new RangeError('invalid circuit configuration');
  }
  let phase = 'closed';
  let failures = 0;
  let openedAt = 0;
  let probeActive = false;
  let generation = 0; // A new outage must not inherit results from older requests.
  const permits = new WeakMap();
  return {
    begin() {
      const decision = decideAttempt({ phase, now: now(), openedAt, cooldownMs, probeActive });
      if (!decision.allow) return null;
      if (decision.probe) {
        phase = 'half-open';
        probeActive = true;
      }
      const permit = { probe: decision.probe };
      permits.set(permit, { generation, probe: decision.probe });
      return permit;
    },
    finish(permit, ok) {
      if (!permit || typeof permit !== 'object' || (ok !== null && typeof ok !== 'boolean')) {
        throw new TypeError('invalid completed attempt');
      }
      const issued = permits.get(permit);
      if (!issued) throw new Error('unexpected or repeated circuit completion');
      permits.delete(permit);
      if (issued.generation !== generation) return; // Started before the last trip.
      if (issued.probe) {
        if (!probeActive || phase !== 'half-open') throw new Error('unexpected probe completion');
        probeActive = false;
        if (ok) { phase = 'closed'; failures = 0; }
        else { phase = 'open'; openedAt = now(); failures = failuresToOpen; generation++; }
      } else if (phase === 'closed') {
        if (ok === null) return; // Caller left before observing a dependency outcome.
        if (ok) failures = 0;
        else if (++failures >= failuresToOpen) { phase = 'open'; openedAt = now(); generation++; }
      }
    },
    snapshot() { return { phase, failures, probeActive, openedAt, cooldownMs }; },
  };
}

// Intentional defect: this lets more than one recovery probe through.
export function decideAttempt({ phase, now, openedAt, cooldownMs, probeActive }) {
  if (phase === 'closed') return { allow: true, probe: false };
  if (phase === 'half-open') return { allow: true, probe: true }; // wrong
  if (now - openedAt >= cooldownMs) return { allow: true, probe: true }; // ignores probeActive
  return { allow: false, probe: false };
}

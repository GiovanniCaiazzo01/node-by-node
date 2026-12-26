// This is a decision exercise. It never executes an operational command.
export function planIncident(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new TypeError('snapshot must be an object');
  }

  const fields = [
    'crossOwnerAccess', 'ticketErrorSpike', 'queueBacklog',
    'databaseReachable', 'previousAppCompatible', 'outboxIntact',
  ];
  for (const field of fields) {
    if (typeof snapshot[field] !== 'boolean') {
      throw new TypeError(`${field} must be a boolean`);
    }
  }

  if (snapshot.crossOwnerAccess) {
    return {
      priority: 'security',
      action: 'isolate-affected-route',
      reason: 'Protect ticket ownership first; preserve evidence and escalate.',
    };
  }
  if (!snapshot.databaseReachable) {
    return {
      priority: 'data',
      action: 'investigate-database',
      reason: 'Confirm database health and durable state before changing releases.',
    };
  }
  if (!snapshot.outboxIntact) {
    return {
      priority: 'data',
      action: 'stop-and-reconcile',
      reason: 'Do not replay or discard events until committed intent is reconciled.',
    };
  }
  if (snapshot.ticketErrorSpike) {
    if (!snapshot.previousAppCompatible) {
      return {
        priority: 'availability',
        action: 'hold-release-and-escalate',
        reason: 'An older app may not understand the current schema or event format.',
      };
    }
    return {
      priority: 'availability',
      action: 'consider-app-rollback',
      reason: 'Check revision and compatibility; do not reverse database changes blindly.',
    };
  }
  if (snapshot.queueBacklog) {
    return {
      priority: 'delivery',
      action: 'inspect-consumers-and-retry',
      reason: 'Preserve queued jobs and outbox records while investigating lag.',
    };
  }
  return {
    priority: 'observe',
    action: 'continue-monitoring',
    reason: 'No constructed alarm is present; this is not a live health check.',
  };
}

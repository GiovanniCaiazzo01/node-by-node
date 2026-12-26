// Decide how many missing worker processes may be started, not how many requests to serve.
export function replacementsNeeded({ desired, live, remainingRestarts, shuttingDown }) {
  for (const [name, value] of Object.entries({ desired, live, remainingRestarts })) {
    if (!Number.isSafeInteger(value) || value < 0 || (name === 'desired' && value === 0)) {
      throw new RangeError(`${name} must be a valid non-negative safe integer`);
    }
  }
  if (desired > 32 || live > desired || typeof shuttingDown !== 'boolean') {
    throw new RangeError('Invalid worker capacity or shutdown state');
  }
  if (shuttingDown) return 0;
  return Math.min(desired - live, remainingRestarts);
}

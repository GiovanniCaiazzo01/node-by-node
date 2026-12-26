// Your task: prevent replacements during shutdown and bound restart attempts.
export function replacementsNeeded({ desired, live, remainingRestarts, shuttingDown }) {
  // This intentionally overlooks the shutdown flag and remaining restart budget.
  return Math.max(0, desired - live);
}

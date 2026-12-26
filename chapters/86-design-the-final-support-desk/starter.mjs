import { journeys } from './blueprint.mjs';

// Deliberate defect: counts only successful journeys; does not ask what happens
// when another owner, a stale admin request, or a failing queue is involved.
export function reviewCoverage(observations) {
  const passed = new Set(observations.filter(item => item.result === 'pass').map(item => item.scenario));
  const incomplete = journeys.map(journey => journey.success).filter(id => !passed.has(id));
  return { ready: incomplete.length === 0, incomplete };
}

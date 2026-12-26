import { requiredScenarios } from './blueprint.mjs';

// One recorded check for every required positive AND negative scenario.
export function reviewCoverage(observations) {
  if (!Array.isArray(observations)) {
    throw new TypeError('observations must be an array');
  }
  const required = new Set(requiredScenarios);
  const observed = new Map();

  for (const item of observations) {
    if (item === null || typeof item !== 'object' || Array.isArray(item) ||
        typeof item.scenario !== 'string' ||
        (item.result !== 'pass' && item.result !== 'fail')) {
      throw new TypeError('each observation needs a scenario and pass/fail result');
    }
    if (!required.has(item.scenario)) {
      throw new RangeError(`unknown scenario: ${item.scenario}`);
    }
    if (observed.has(item.scenario)) {
      throw new RangeError(`duplicate scenario: ${item.scenario}`);
    }
    observed.set(item.scenario, item.result);
  }

  const incomplete = requiredScenarios.filter(id => observed.get(id) !== 'pass');
  return { ready: incomplete.length === 0, incomplete };
}

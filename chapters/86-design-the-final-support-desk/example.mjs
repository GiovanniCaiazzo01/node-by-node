import assert from 'node:assert/strict';
import { eventBudget, journeys, requiredScenarios } from './blueprint.mjs';

for (const journey of journeys) {
  console.log(`${journey.id}: ${journey.path}`);
}

const budget = eventBudget({ eligible: 10_000, target: 0.99, observedBad: 101 });
assert.equal(budget.allowedBad, 100);
assert.equal(budget.remaining, -1);
assert.equal(requiredScenarios.length, 12);
console.log(`Illustrative 99% good-event target: 100 bad events allowed out of 10000`);
console.log(`If 101 are bad: budget exceeded by 1`);
console.log(`Critical acceptance scenarios to investigate: ${requiredScenarios.length}`);
console.log('This script plans tests; it does not execute an API, SQL or a queue.');

import assert from 'node:assert/strict';
import { planIncident } from './solution.mjs';

// These are invented incident snapshots for practice, not production telemetry.
const normal = {
  crossOwnerAccess: false,
  ticketErrorSpike: false,
  queueBacklog: false,
  databaseReachable: true,
  previousAppCompatible: true,
  outboxIntact: true,
};
const drills = [
  ['unsafe read after deployment', { crossOwnerAccess: true, ticketErrorSpike: true }, 'isolate-affected-route'],
  ['errors after incompatible migration', { ticketErrorSpike: true, previousAppCompatible: false }, 'hold-release-and-escalate'],
  ['queue worker stops', { queueBacklog: true }, 'inspect-consumers-and-retry'],
  ['healthy-looking system', {}, 'continue-monitoring'],
];
for (const [label, changes, expected] of drills) {
  const plan = planIncident({ ...normal, ...changes });
  assert.equal(plan.action, expected);
  console.log(`${label}: ${plan.priority} -> ${plan.action}`);
}
console.log('DRY RUN ONLY: no HTTP, SQL, queue or deployment was changed.');

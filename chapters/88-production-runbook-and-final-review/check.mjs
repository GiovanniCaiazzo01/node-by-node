import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const filename = process.argv[2];
if (process.argv.length !== 3 || !filename) {
  console.error('Usage: node check.mjs ./answer.mjs');
  process.exitCode = 2;
} else {
  const candidateUrl = pathToFileURL(resolve(filename));
  const answerFile = await stat(candidateUrl).catch(() => null);
  if (!answerFile?.isFile() || candidateUrl.href === import.meta.url) {
    console.error('SETUP: provide an existing answer module');
    process.exit(2);
  }

  const base = {
    crossOwnerAccess: false,
    ticketErrorSpike: false,
    queueBacklog: false,
    databaseReachable: true,
    previousAppCompatible: true,
    outboxIntact: true,
  };
  const rules = [
    ['ownership exposure', { crossOwnerAccess: true }, 'isolate-affected-route', 'security'],
    ['database unavailable', { databaseReachable: false }, 'investigate-database', 'data'],
    ['uncertain outbox', { outboxIntact: false }, 'stop-and-reconcile', 'data'],
    ['schema incompatible', { ticketErrorSpike: true, previousAppCompatible: false }, 'hold-release-and-escalate', 'availability'],
    ['safe app rollback candidate', { ticketErrorSpike: true }, 'consider-app-rollback', 'availability'],
    ['queue lag', { queueBacklog: true }, 'inspect-consumers-and-retry', 'delivery'],
    ['normal', {}, 'continue-monitoring', 'observe'],
  ];
  const signals = Object.keys(base);
  const scenarioCount = 2 ** signals.length;
  const malformed = [undefined, null, [], {}, { ...base, queueBacklog: null }, { ...base, databaseReachable: 1 }];
  for (const signal of signals) {
    const missing = { ...base };
    delete missing[signal];
    malformed.push(missing, { ...base, [signal]: 'true' });
  }
  try {
    const candidate = await import(candidateUrl.href);
    if (typeof candidate.planIncident !== 'function') {
      throw new Error('Export a planIncident(snapshot) function');
    }
    for (let mask = 0; mask < scenarioCount; mask++) {
      const snapshot = Object.freeze(Object.fromEntries(signals.map((signal, index) =>
        [signal, mask & (1 << index) ? !base[signal] : base[signal]])));
      // The first matching rule wins, including when several alarms are active.
      const [label, , action, priority] = rules.find(([, conditions]) =>
        Object.entries(conditions).every(([signal, value]) => snapshot[signal] === value));
      const result = candidate.planIncident(snapshot);
      if (!result || result.action !== action || result.priority !== priority) {
        throw new Error(`${label} for ${JSON.stringify(snapshot)}: expected ${priority}/${action}, got ${JSON.stringify(result)}`);
      }
      if (typeof result.reason !== 'string' || result.reason.trim() === '') {
        throw new Error(`${label}: reason must be a non-empty string after trimming`);
      }
    }
    for (const invalid of malformed) {
      assert.throws(() => candidate.planIncident(invalid), TypeError,
        `Malformed incident evidence must throw TypeError: ${JSON.stringify(invalid)}`);
    }
    console.log(`PASS: ${scenarioCount} incident paths and ${malformed.length} malformed inputs`);
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}

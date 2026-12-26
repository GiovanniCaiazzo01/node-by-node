import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

if (process.argv.length !== 3 || !/^\.?\.?\/?[\w./-]+\.mjs$/.test(process.argv[2])) {
  console.error('Usage: node check.mjs starter.mjs');
  process.exit(2);
}

function deferred() {
  let resolvePromise;
  const promise = new Promise(resolve => { resolvePromise = resolve; });
  return { promise, resolve: resolvePromise };
}

async function withinDeadline(run, description) {
  let watchdog;
  const deadline = new Promise((_, reject) => {
    watchdog = setTimeout(() => reject(new Error(`Timed out waiting for ${description}`)), 2000);
  });
  try {
    return await Promise.race([run(), deadline]);
  } finally {
    clearTimeout(watchdog);
  }
}

try {
  const { loadTicketView } = await import(pathToFileURL(resolve(process.argv[2])).href);
  assert.equal(typeof loadTicketView, 'function', 'Expected loadTicketView export');
  const ticketGate = deferred();
  const activityGate = deferred();
  const bothStarted = deferred();
  const called = [];
  const track = (loader, gate, value) => async id => {
    called.push(`${loader}:${id}`);
    if (called.includes('ticket:101') && called.includes('activity:101')) bothStarted.resolve();
    await gate.promise;
    return value;
  };
  const pending = Promise.resolve().then(() => loadTicketView(101, {
    loadTicket: track('ticket', ticketGate, { id: 101, title: 'Cannot log in' }),
    loadActivity: track('activity', activityGate, { commentCount: 3 }),
  }));
  const prematureView = pending.then(() => {
    throw new Error('The ticket view finished before both loaders returned');
  });
  try {
    const view = await withinDeadline(async () => {
      await Promise.race([bothStarted.promise, prematureView]);
      ticketGate.resolve();
      await Promise.race([nextTurn(), prematureView]);
      activityGate.resolve();
      return pending;
    }, 'both independent reads or their results');
    assert.deepEqual(view, { id: 101, title: 'Cannot log in', commentCount: 3 });
    assert.deepEqual(called.sort(), ['activity:101', 'ticket:101']);
  } finally {
    ticketGate.resolve();
    activityGate.resolve();
  }

  for (const failingLoader of ['loadTicket', 'loadActivity']) {
    const calls = [];
    const read = (name, value) => async id => {
      calls.push(`${name}:${id}`);
      if (name === failingLoader) throw new Error('dependency down');
      return value;
    };
    const dependencies = {
      loadTicket: read('loadTicket', { id: 303, title: 'Cannot log in' }),
      loadActivity: read('loadActivity', { commentCount: 3 }),
    };
    await withinDeadline(() => assert.rejects(() => loadTicketView(303, dependencies), undefined,
      `reject when ${failingLoader} fails`), `rejection from ${failingLoader}`);
    assert.deepEqual(calls.sort(), ['loadActivity:303', 'loadTicket:303'],
      `call both loaders exactly once with the requested ID when ${failingLoader} fails`);
  }
  const nextView = await withinDeadline(() => loadTicketView(202, {
    loadTicket: async id => ({ id, title: 'Other ticket' }),
    loadActivity: async id => ({ commentCount: id }),
  }), 'the view for a different ticket');
  assert.deepEqual(nextView, { id: 202, title: 'Other ticket', commentCount: 202 });
  console.log('PASS: reads overlap, results match and either failure rejects the view');
} catch (error) {
  console.error('FAIL:', error.message);
  process.exitCode = 1;
}

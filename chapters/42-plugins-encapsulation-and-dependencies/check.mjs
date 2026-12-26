import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { makeTicketRepository } from './repository.mjs';

if (process.argv.length !== 3 || !process.argv[2]?.endsWith('.mjs') || !existsSync(resolve(process.argv[2]))) {
  console.error('Usage: node check.mjs <existing-candidate.mjs>');
  process.exit(2);
}

let app;
let other;
let withDefault;
try {
  const { buildApp } = await import(pathToFileURL(resolve(process.argv[2])).href);
  assert.equal(typeof buildApp, 'function', 'candidate must export buildApp');

  let ownerCalls = 0;
  let countCalls = 0;
  const repository = Object.freeze({
    forOwner(ownerId) {
      ownerCalls++;
      assert.equal(ownerId, 1, 'fixed training owner must be 1');
      return [{ id: 701, title: 'Injected fixture' }];
    },
    countOpen() {
      countCalls++;
      return 7;
    }
  });

  app = buildApp({ repository });
  await app.ready();
  assert.equal(app.hasDecorator('ticketRepository'), false, 'repository leaked to root');
  assert.equal(app.hasDecorator('customerLabel'), false, 'label leaked to root');

  const health = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(health.statusCode, 200);
  assert.deepEqual(health.json(), { ok: true });

  const customer = await app.inject({ method: 'GET', url: '/desk/customer/tickets' });
  assert.equal(customer.statusCode, 200);
  assert.deepEqual(customer.json(), {
    label: 'owner-1-training',
    tickets: [{ id: 701, title: 'Injected fixture' }]
  });
  assert.equal(ownerCalls, 1, 'customer route must use injected repository');

  const staff = await app.inject({ method: 'GET', url: '/desk/staff/summary' });
  assert.equal(staff.statusCode, 200);
  assert.deepEqual(staff.json(), { openTickets: 7, seesCustomerLabel: false });
  assert.equal(countCalls, 1, 'staff route must use injected repository');

  for (const url of ['/staff/summary', '/customer/tickets', '/desk/unknown']) {
    const missing = await app.inject({ method: 'GET', url });
    assert.equal(missing.statusCode, 404, `unexpected route exposed at ${url}`);
  }

  // A new app must use its own injected repository, not module-level state.
  other = buildApp({ repository: {
    forOwner(ownerId) { assert.equal(ownerId, 1); return []; },
    countOpen() { return 0; }
  } });
  await other.ready();
  assert.equal(other.hasDecorator('ticketRepository'), false, 'second root leaked repository');
  const second = await other.inject({ method: 'GET', url: '/desk/customer/tickets' });
  assert.equal(second.statusCode, 200);
  assert.deepEqual(second.json(), { label: 'owner-1-training', tickets: [] });
  const summary = await other.inject({ method: 'GET', url: '/desk/staff/summary' });
  assert.deepEqual(summary.json(), { openTickets: 0, seesCustomerLabel: false });

  withDefault = buildApp();
  const defaultRepository = makeTicketRepository();
  const defaultCustomer = await withDefault.inject({ method: 'GET', url: '/desk/customer/tickets' });
  assert.equal(defaultCustomer.statusCode, 200, 'buildApp() must work without an injected repository');
  assert.deepEqual(defaultCustomer.json(), {
    label: 'owner-1-training',
    tickets: defaultRepository.forOwner(1)
  });
  const defaultStaff = await withDefault.inject({ method: 'GET', url: '/desk/staff/summary' });
  assert.equal(defaultStaff.statusCode, 200);
  assert.deepEqual(defaultStaff.json(), { openTickets: defaultRepository.countOpen(), seesCustomerLabel: false });

  console.log('PASS: injected dependency, sibling isolation, prefixes, and independent app instances');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (withDefault) await withDefault.close();
  if (other) await other.close();
  if (app) await app.close();
}

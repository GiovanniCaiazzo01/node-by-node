import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewSecurity } from './review.mjs';
import { makeDesk } from '../54-integration-and-negative-case-tests/desk-fixture.mjs';
import { makeDesk as unsafeDesk } from './unsafe-unscoped.mjs';
import { getTicket } from '../51-support-desk-crud/service.mjs';

// An independent test process runs the same scenarios for the default fixture.
test('security review covers six behavior boundaries', async () => {
  const checks = await reviewSecurity(makeDesk);
  assert.equal(checks.length, 6);
  assert.ok(checks.includes('object ownership and unchanged state'));
});

test('the deliberate unscoped repository is rejected for cross-owner read', async () => {
  await assert.rejects(reviewSecurity(unsafeDesk), /cross-owner read must be denied/);
});

test('the normal repository does not reveal an owner-private ticket', async () => {
  const { repo, bob } = makeDesk();
  assert.deepEqual(await getTicket(repo, bob, 10), { kind: 'not_found' });
});

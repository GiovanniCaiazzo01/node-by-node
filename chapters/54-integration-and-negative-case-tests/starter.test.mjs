import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDesk } from './desk-fixture.mjs';
import { getTicket } from '../51-support-desk-crud/service.mjs';

// Begin with a passing path, then add your own independent negative-case tests.
test('the owner can read ticket 10', async () => {
  const { repo, alice } = makeDesk();
  assert.equal((await getTicket(repo, alice, 10)).kind, 'ok');
});

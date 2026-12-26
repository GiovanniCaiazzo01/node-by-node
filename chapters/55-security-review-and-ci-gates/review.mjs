import assert from 'node:assert/strict';
import { createTicket, getTicket, editTicket, deleteTicket } from '../51-support-desk-crud/service.mjs';
import { listAdminQueue, changeTicketStatus } from '../52-administrative-workflows/admin.mjs';

// These checks exercise real service modules against a fresh repository per scenario.
// The supplied principal stands in for an already verified session: HTTP auth is NOT tested.
export async function reviewSecurity(makeFixture) {
  const checks = [];
  {
    const { repo, alice } = makeFixture();
    const before = repo.snapshot();
    assert.equal((await getTicket(repo, null, 10)).kind, 'unauthenticated', 'missing identity');
    assert.equal((await getTicket(repo, alice, 10)).kind, 'ok', 'valid owner read');
    assert.deepEqual(repo.snapshot(), before, 'reads must not change rows');
    checks.push('identity and legitimate access');
  }
  {
    const { repo, bob } = makeFixture();
    const before = repo.snapshot();
    assert.equal((await getTicket(repo, bob, 10)).kind, 'not_found', 'cross-owner read must be denied');
    assert.equal((await editTicket(repo, bob, 10, { title: 'Taken over' })).kind,
      'not_found', 'cross-owner edit must be denied');
    assert.equal((await deleteTicket(repo, bob, 10)).kind,
      'not_found', 'cross-owner delete must be denied');
    assert.deepEqual(repo.snapshot(), before, 'denied cross-owner actions must not change rows');
    checks.push('object ownership and unchanged state');
  }
  {
    const { repo, alice } = makeFixture();
    const before = repo.snapshot();
    assert.equal((await createTicket(repo, alice, {
      title: 'New problem', description: 'Please investigate', ownerId: 2,
    })).kind, 'invalid', 'caller must not assign owner');
    assert.equal((await editTicket(repo, alice, 10, { status: 'resolved' })).kind,
      'invalid', 'caller must not change status through owner route');
    assert.deepEqual(repo.snapshot(), before, 'rejected fields must not mutate state');
    checks.push('untrusted field allowlist');
  }
  {
    const { repo, alice } = makeFixture();
    const before = repo.snapshot();
    assert.equal((await listAdminQueue(repo, alice)).kind, 'forbidden', 'admin queue requires admin');
    assert.equal((await changeTicketStatus(repo, alice, 10, {
      expectedStatus: 'open', status: 'in_progress',
    })).kind, 'forbidden', 'admin write requires admin');
    assert.deepEqual(repo.snapshot(), before, 'denied admin writes must not change state');
    checks.push('administrator permission');
  }
  {
    const { repo, alice, admin } = makeFixture();
    const ownerResponse = (await getTicket(repo, alice, 10)).ticket;
    const adminResponse = (await listAdminQueue(repo, admin)).tickets[0];
    assert.deepEqual(Object.keys(ownerResponse).sort(),
      ['description', 'id', 'status', 'title'], 'owner response fields');
    assert.deepEqual(Object.keys(adminResponse).sort(),
      ['description', 'id', 'ownerId', 'status', 'title'], 'admin response fields');
    checks.push('explicit public response shapes');
  }
  {
    const { repo, admin, alice } = makeFixture();
    const change = { expectedStatus: 'open', status: 'in_progress' };
    assert.equal((await changeTicketStatus(repo, admin, 10, change)).kind, 'ok', 'first transition');
    const beforeStale = repo.snapshot();
    assert.equal((await changeTicketStatus(repo, admin, 10, change)).kind,
      'conflict', 'stale transition must be denied');
    assert.deepEqual(repo.snapshot(), beforeStale, 'stale transition must not overwrite state');
    assert.equal((await getTicket(repo, alice, 10)).ticket.status, 'in_progress');
    checks.push('stale write refusal');
  }
  return checks;
}

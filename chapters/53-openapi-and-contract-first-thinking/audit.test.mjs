import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { contract } from './contract.mjs';
import { unsafeDocument } from './unsafe-undocumented.mjs';
import { auditContract } from './audit.mjs';
const copy = () => structuredClone(contract);
test('reference contract passes the focused policy audit', () => {
  assert.deepEqual(auditContract(contract), []);
});
test('a missing bearer requirement is visible', () => {
  const doc = copy();
  delete doc.paths['/tickets/{id}'].get.security;
  assert.match(auditContract(doc).join(' '), /Missing bearer requirement/);
});
test('private data in a public response shape is rejected', () => {
  const doc = copy();
  doc.components.schemas.Ticket.properties.internalNote = { type: 'string' };
  assert.match(auditContract(doc).join(' '), /Unsafe or incomplete public Ticket/);
});
test('missing conflict documentation is rejected', () => {
  const doc = copy();
  delete doc.paths['/admin/tickets/{id}/status'].patch.responses['409'];
  assert.match(auditContract(doc).join(' '), /Missing documented 409/);
});
test('a conditional update must require expectedStatus', () => {
  const doc = copy();
  doc.components.schemas.StatusChange.required = ['status'];
  assert.match(auditContract(doc).join(' '), /both states/);
});
test('operation IDs are checked, not merely route presence', () => {
  const doc = copy();
  doc.paths['/admin/tickets/{id}/status'].patch.operationId = 'getOwnTicket';
  assert.match(auditContract(doc).join(' '), /operationId/);
});
test('deliberately incomplete candidate fails for contract reasons', () => {
  assert.match(auditContract(unsafeDocument).join(' '), /bearer requirement/);
});
test('checker accepts reference and rejects deliberate unsafe case', () => {
  const good = spawnSync(process.execPath, ['check.mjs', 'contract.mjs'], { cwd: import.meta.dirname, encoding: 'utf8' });
  const bad = spawnSync(process.execPath, ['check.mjs', 'unsafe-undocumented.mjs'], { cwd: import.meta.dirname, encoding: 'utf8' });
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /PASS: documented/);
  assert.equal(bad.status, 1, bad.stderr);
  assert.match(bad.stderr, /Missing bearer requirement/);
});

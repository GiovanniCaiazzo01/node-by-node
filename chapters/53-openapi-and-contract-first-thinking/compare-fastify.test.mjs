import assert from 'node:assert/strict';
import test from 'node:test';
import { contract } from './contract.mjs';
import { compareFastifyDocument } from './compare-fastify.mjs';

test('the hand-authored contract satisfies the generated-document comparison policy', () => {
  assert.deepEqual(compareFastifyDocument(contract), []);
});

test('an undocumented admin auth requirement is identified', () => {
  const document = structuredClone(contract);
  delete document.paths['/admin/tickets/{id}/status'].patch.security;
  assert.match(compareFastifyDocument(document).join(' '), /missing Bearer requirement/);
});

test('a private field added to a public response is identified', () => {
  const document = structuredClone(contract);
  document.components.schemas.Ticket.properties.internalNote = { type: 'string' };
  assert.match(compareFastifyDocument(document).join(' '), /public object fields/);
});

test('omitting expectedStatus from the request is identified', () => {
  const document = structuredClone(contract);
  document.components.schemas.StatusChange.required = ['status'];
  assert.match(compareFastifyDocument(document).join(' '), /required fields drifted/);
});

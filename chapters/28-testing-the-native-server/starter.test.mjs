import test from 'node:test';
import assert from 'node:assert/strict';
import { withServer, send } from './test-helpers.mjs';

const serverModule = process.env.SERVER_TARGET ?? '../27-trust-boundaries-and-http-security/solution.js';
const { createSecurityServer } = await import(new URL(serverModule, import.meta.url));

// This green test is deliberately too weak: broken-server.mjs also passes.
test('GET /tickets replies 200 and contains a ticket ID', async () => {
  await withServer(createSecurityServer, async (port) => {
    const reply = await send(port);
    assert.equal(reply.status, 200);
    assert.match(reply.body.toString('utf8'), /T-42/);
  });
});

// Your task: add assertions that reject the broken fixture while retaining
// every passing assertion against Chapter 27's real server.

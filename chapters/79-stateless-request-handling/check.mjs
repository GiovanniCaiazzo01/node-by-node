import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const candidate = process.argv[2];
if (!candidate || !candidate.endsWith('.mjs')) {
  console.error('Usage: node check.mjs <trusted-local-candidate.mjs>');
  process.exit(2);
}
try {
  // The learner chooses a trusted local module; importing runs its code.
  const { resolveTicket } = await import(pathToFileURL(resolve(candidate)).href);
  assert.equal(typeof resolveTicket, 'function');
  const token1 = 'A'.repeat(32), token2 = 'B'.repeat(30) + '-_', revoked = 'C'.repeat(32);
  const sessions = new Map([[token1, { userId: 'u-1' }], [token2, { userId: 'u-2' }]]);
  const tickets = new Map([
    ['t-101', { id: 't-101', ownerId: 'u-1', title: 'Reset password', status: 'open' }],
    ['t-202', { id: 't-202', ownerId: 'u-2', title: 'Update address', status: 'resolved' }],
  ]);
  let calls = 0;
  let ticketReads = 0;
  let unavailable = false;
  const dependencies = {
    readSession: async (token) => {
      calls++;
      if (unavailable) throw new Error('secret session store detail');
      return sessions.get(token) ?? null;
    },
    readTicket: async (id) => {
      ticketReads++;
      return tickets.get(id) ?? null;
    },
  };
  const run = (token, ticketId = 't-101') => resolveTicket({ authorization: token ? `Bearer ${token}` : null, ticketId }, dependencies);
  const first = await run(token1);
  assert.deepEqual(first, { status: 200, body: { ticket: { id: 't-101', title: 'Reset password', status: 'open' } } });
  assert.equal((await run(token2, 't-202')).status, 200);
  const foreign = await run(token2);
  assert.equal(foreign.status, 404, 'must hide another owner ticket');
  const absent = await resolveTicket({ authorization: `Bearer ${token2}`, ticketId: 't-101' }, {
    ...dependencies, readTicket: async () => null,
  });
  assert.deepEqual(foreign, absent, 'the same request must look identical when the ticket is absent');
  assert.equal((await run(token1)).status, 200, 'owner must not depend on last request');
  const readsBeforeUnknownToken = ticketReads;
  assert.equal((await run(revoked)).status, 401, 'revoked/unknown token must not reuse last identity');
  assert.equal(ticketReads, readsBeforeUnknownToken, 'an unknown token must not read a ticket');
  const callsBeforeMalformed = calls;
  for (const authorization of [null, [], '', `Basic ${token1}`, 'Bearer ', `Bearer ${token1}!`, `Bearer ${token1} extra`]) {
    const result = await resolveTicket({ authorization, ticketId: 't-101' }, dependencies);
    assert.equal(result.status, 401, 'missing or malformed bearer credential');
  }
  assert.equal(calls, callsBeforeMalformed, 'malformed credentials must not reach the session store');
  assert.equal(ticketReads, readsBeforeUnknownToken, 'malformed credentials must not read a ticket');
  assert.equal((await run(token1, 't-999')).status, 404, 'missing ticket');
  unavailable = true;
  const readsBeforeOutage = ticketReads;
  const sessionFailure = await run(token1);
  assert.equal(sessionFailure.status, 503, 'store outage must fail closed');
  assert.ok(!JSON.stringify(sessionFailure).includes('secret session store detail'));
  unavailable = false;
  sessions.delete(token1);
  assert.equal((await run(token1)).status, 401, 'revoked session must disappear immediately');
  assert.equal(ticketReads, readsBeforeOutage, 'a session outage or revocation must not read a ticket');
  assert.equal((await run(token2, 't-202')).status, 200, 'other owner unaffected');
  const failingTicket = { ...dependencies, readTicket: async () => { throw new Error('secret database detail'); } };
  const ticketFailure = await resolveTicket({ authorization: `Bearer ${token2}`, ticketId: 't-202' }, failingTicket);
  assert.equal(ticketFailure.status, 503, 'ticket failure must be safely reported');
  assert.ok(!JSON.stringify(ticketFailure).includes('secret database detail'), 'do not expose the ticket exception');
  assert.equal(calls, 11, 'each well-formed credential must be checked afresh');

  let authenticated = false;
  let readBeforeAuthentication = false;
  const ordered = await resolveTicket({ authorization: `Bearer ${token2}`, ticketId: 't-202' }, {
    async readSession(token) {
      await Promise.resolve();
      const session = sessions.get(token);
      authenticated = Boolean(session);
      return session;
    },
    async readTicket(id) {
      readBeforeAuthentication ||= !authenticated;
      return tickets.get(id);
    },
  });
  assert.equal(ordered.status, 200);
  assert.equal(readBeforeAuthentication, false, 'wait for the session lookup before reading a ticket');
  console.log('PASS: bearer validation, fresh authentication, ownership, revocation and safe dependency failures');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}

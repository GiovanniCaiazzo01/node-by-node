import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createGoogleSignIn, createMemoryPendingStore } from './flow.mjs';
import { resolveGoogleUser } from './identity.mjs';

const clock = () => 1900000000;
function harness({ verified = {}, found = null, collidingEmail = false, now = clock } = {}) {
  const calls = { exchange: [], verify: [], issue: [], create: [] };
  let challengeNonce;
  const identities = {
    async findByGoogleSubject() { return found; },
    async existsByEmail() { return collidingEmail; },
    async createGoogleUser(data) { calls.create.push(data); return { id: 9 }; },
  };
  const provider = {
    async exchangeCode(data) { calls.exchange.push(data); return { idToken: 'opaque-token' }; },
    async verifyIdToken(data) {
      calls.verify.push(data);
      return { iss: 'https://accounts.google.com', aud: 'client-1',
        exp: 1900000300, sub: 'google-sub-77', nonce: challengeNonce,
        email: 'reader@example.test', email_verified: true, ...verified };
    },
  };
  const flow = createGoogleSignIn({ clientId: 'client-1',
    redirectUri: 'https://support.example.test/callback', pending: createMemoryPendingStore(),
    identities, provider, sessions: { async issue(value) { calls.issue.push(value); return { userId: value.userId }; } },
    nowSeconds: now });
  async function start() {
    const url = new URL((await flow.begin('bound-cookie-1')).authorizationUrl);
    challengeNonce = url.searchParams.get('nonce');
    return { url, state: url.searchParams.get('state') };
  }
  return { calls, flow, start };
}

test('authorization URL uses code, PKCE S256, state and nonce', async () => {
  const h = harness();
  const { url, state } = await h.start();
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('scope'), 'openid email');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(state.length >= 40);
  assert.notEqual(state, url.searchParams.get('nonce'));
  const result = await h.flow.finish({ browserBinding: 'bound-cookie-1', state, code: 'test-code' });
  assert.deepEqual(result, { userId: 9 });
  const challenge = createHash('sha256').update(h.calls.exchange[0].codeVerifier).digest('base64url');
  assert.equal(url.searchParams.get('code_challenge'), challenge);
  assert.deepEqual(h.calls.verify[0], { idToken: 'opaque-token', audience: 'client-1' });
  assert.deepEqual(h.calls.issue, [{ userId: 9 }]);
});

test('a callback can consume a state only once', async () => {
  const h = harness(); const { state } = await h.start();
  const callback = { browserBinding: 'bound-cookie-1', state, code: 'test-code' };
  await h.flow.finish(callback);
  await assert.rejects(h.flow.finish(callback), /state rejected/);
  assert.equal(h.calls.exchange.length, 1);
});

test('an unrecognized state never calls the token endpoint', async () => {
  const h = harness();
  await assert.rejects(h.flow.finish({ browserBinding: 'bound-cookie-1',
    state: 'fake', code: 'test-code' }), /state rejected/);
  assert.equal(h.calls.exchange.length, 0);
});

test('another browser cannot redeem the pending sign-in', async () => {
  const h = harness(); const { state } = await h.start();
  await assert.rejects(h.flow.finish({ browserBinding: 'another-browser', state,
    code: 'test-code' }), /state rejected/);
  assert.equal(h.calls.exchange.length, 0);
});

test('an expired state fails before exchanging code', async () => {
  let current = 1900000000;
  const h = harness({ now: () => current }); const { state } = await h.start();
  current += 301;
  await assert.rejects(h.flow.finish({ browserBinding: 'bound-cookie-1', state,
    code: 'test-code' }), /state rejected/);
  assert.equal(h.calls.exchange.length, 0);
});

test('wrong nonce cannot issue a local session', async () => {
  const h = harness({ verified: { nonce: 'wrong' } }); const { state } = await h.start();
  await assert.rejects(h.flow.finish({ browserBinding: 'bound-cookie-1', state,
    code: 'test-code' }), /claims rejected/);
  assert.equal(h.calls.issue.length, 0);
});

test('wrong audience or issuer cannot issue a session', async () => {
  for (const verified of [{ aud: 'other-client' }, { iss: 'https://attacker.test' }]) {
    const h = harness({ verified }); const { state } = await h.start();
    await assert.rejects(h.flow.finish({ browserBinding: 'bound-cookie-1', state,
      code: 'test-code' }), /claims rejected/);
    assert.equal(h.calls.issue.length, 0);
  }
});

test('expiry and malformed subject are rejected by account policy', async () => {
  const identities = { async findByGoogleSubject() { throw Error('should not read'); } };
  for (const override of [{ exp: 1900000000 }, { sub: '' }]) {
    await assert.rejects(resolveGoogleUser({ claims: { iss: 'https://accounts.google.com',
      aud: 'client-1', exp: 1900000300, sub: 's', nonce: 'n', ...override },
      identities, clientId: 'client-1', nonce: 'n', nowSeconds: 1900000000 }), /claims rejected/);
  }
});

test('existing Google subject resolves without new account creation', async () => {
  const h = harness({ found: { id: 44 } }); const { state } = await h.start();
  assert.deepEqual(await h.flow.finish({ browserBinding: 'bound-cookie-1', state,
    code: 'test-code' }), { userId: 44 });
  assert.equal(h.calls.create.length, 0);
});

test('same email on unrelated local account requires explicit linking', async () => {
  const h = harness({ collidingEmail: true }); const { state } = await h.start();
  await assert.rejects(h.flow.finish({ browserBinding: 'bound-cookie-1', state,
    code: 'test-code' }), /linking required/);
  assert.equal(h.calls.create.length, 0);
  assert.equal(h.calls.issue.length, 0);
});

test('unverified email cannot provision a new Google identity', async () => {
  const h = harness({ verified: { email_verified: false } }); const { state } = await h.start();
  await assert.rejects(h.flow.finish({ browserBinding: 'bound-cookie-1', state,
    code: 'test-code' }), /Verified email required/);
  assert.equal(h.calls.create.length, 0);
});

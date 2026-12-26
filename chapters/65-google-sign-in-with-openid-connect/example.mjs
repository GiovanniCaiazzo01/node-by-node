import { createGoogleSignIn, createMemoryPendingStore } from './flow.mjs';

const identities = {
  async findByGoogleSubject() { return null; },
  async existsByEmail() { return false; },
  async createGoogleUser() { return { id: 7 }; },
};
let nonceFromRequest;
const provider = {
  async exchangeCode({ code, codeVerifier }) {
    if (code !== 'one-time-code' || !codeVerifier) throw new Error('Code rejected');
    return { idToken: 'opaque-id-token-for-offline-example' };
  },
  async verifyIdToken() {
    // This fake is for teaching the orchestration only. It verifies NO signature.
    return { iss: 'https://accounts.google.com', aud: 'example-client',
      exp: 1900000300, sub: 'google-sub-123', nonce: nonceFromRequest,
      email: 'reader@example.test', email_verified: true };
  },
};
const flow = createGoogleSignIn({ clientId: 'example-client',
  redirectUri: 'https://support.example.test/auth/google/callback',
  provider, pending: createMemoryPendingStore(), identities,
  sessions: { async issue({ userId }) { return { userId, localSession: 'not-printed' }; } },
  nowSeconds: () => 1900000000 });
const start = await flow.begin('server-validated-browser-binding');
const redirect = new URL(start.authorizationUrl);
nonceFromRequest = redirect.searchParams.get('nonce');
const state = redirect.searchParams.get('state');
const session = await flow.finish({ browserBinding: 'server-validated-browser-binding',
  state, code: 'one-time-code' });
console.log(`authorization code + PKCE: ${redirect.searchParams.get('response_type')}, ${redirect.searchParams.get('code_challenge_method')}`);
console.log(`local session issued for user: ${session.userId}`);
try {
  await flow.finish({ browserBinding: 'server-validated-browser-binding',
    state, code: 'one-time-code' });
} catch {
  console.log('second callback: rejected');
}

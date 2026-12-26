import { createHash, randomBytes } from 'node:crypto';
import { resolveGoogleUser } from './identity.mjs';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

/** A single-process teaching store, not a distributed session or callback store. */
export function createMemoryPendingStore() {
  const entries = new Map();
  return {
    async put(state, attempt) {
      if (entries.has(state)) throw new Error('Duplicate login state');
      entries.set(state, attempt);
    },
    async take(state) {
      // Delete before the first await: one caller may consume this state.
      const attempt = entries.get(state);
      entries.delete(state);
      return attempt;
    },
  };
}

/**
 * provider.exchangeCode must exchange the code using the supplied PKCE verifier.
 * provider.verifyIdToken must verify Google's signature, issuer, expiry and audience.
 * Neither guarantee is implemented by the injected test doubles.
 */
export function createGoogleSignIn({ clientId, redirectUri, provider, pending, identities, sessions,
  nowSeconds = () => Math.floor(Date.now() / 1000) }) {
  if (typeof clientId !== 'string' || !clientId ||
      typeof redirectUri !== 'string' || !redirectUri.startsWith('https://') ||
      !provider || !pending || !identities || !sessions) {
    throw new TypeError('Trusted OIDC configuration required');
  }

  async function begin(browserBinding) {
    if (typeof browserBinding !== 'string' || !browserBinding) {
      throw new Error('Trusted browser binding required');
    }
    const state = randomBytes(32).toString('base64url');
    const nonce = randomBytes(32).toString('base64url');
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    await pending.put(state, {
      browserBinding, nonce, codeVerifier, expiresAt: nowSeconds() + 300,
    });
    const url = new URL(GOOGLE_AUTH_URL);
    for (const [key, value] of Object.entries({
      client_id: clientId, redirect_uri: redirectUri, response_type: 'code',
      scope: 'openid email', state, nonce, code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    })) url.searchParams.set(key, value);
    return { authorizationUrl: url.toString() };
  }

  async function finish({ browserBinding, state, code }) {
    if (typeof browserBinding !== 'string' || !browserBinding ||
        typeof state !== 'string' || !state || state.length > 256 ||
        typeof code !== 'string' || !code || code.length > 4096) {
      throw new Error('Invalid sign-in callback');
    }
    const attempt = await pending.take(state);
    if (!attempt || attempt.browserBinding !== browserBinding ||
        attempt.expiresAt <= nowSeconds()) {
      throw new Error('Sign-in state rejected');
    }
    const tokens = await provider.exchangeCode({ code, codeVerifier: attempt.codeVerifier,
      redirectUri });
    if (typeof tokens?.idToken !== 'string' || !tokens.idToken) {
      throw new Error('Missing ID token');
    }
    // This MUST be a real signature-checking verifier in a deployed application.
    const claims = await provider.verifyIdToken({ idToken: tokens.idToken, audience: clientId });
    const user = await resolveGoogleUser({ claims, identities, clientId,
      nonce: attempt.nonce, nowSeconds: nowSeconds() });
    // Issue our own revocable Support Desk session, not Google's access token.
    return sessions.issue({ userId: user.id });
  }

  return { begin, finish };
}

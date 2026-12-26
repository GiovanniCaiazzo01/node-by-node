import { normalizeEmail } from '../48-registration-and-password-security/registration.mjs';
import { acceptablePassword, verifyPassword } from '../48-registration-and-password-security/password.mjs';
import { digestToken, issueToken, tokenFromAuthorization } from './tokens.mjs';

// A well-formed record that matches no known password. Verifying against it makes
// an unknown email cost the same scrypt work as a wrong password.
const NO_ACCOUNT = `scrypt-v1$131072$8$1$${'0'.repeat(32)}$${'0'.repeat(128)}`;

// Store contract: findUser(email), saveSession({digest,userId,expiresAt}),
// findActiveSession(digest, at), and deleteSession(digest).
export async function login(store, credentials, now = () => Date.now()) {
  const email = normalizeEmail(credentials?.email);
  if (!email || !acceptablePassword(credentials?.password)) return { kind: 'invalid' };
  const user = await store.findUser(email);
  const matches = await verifyPassword(credentials.password, user?.password_hash ?? NO_ACCOUNT);
  if (!user || !matches) return { kind: 'denied' };
  const session = issueToken(now());
  await store.saveSession({ digest: session.digest, userId: user.id, expiresAt: session.expiresAt });
  return { kind: 'ok', token: session.token, expiresAt: session.expiresAt.toISOString() };
}

export async function currentUser(store, authorization, now = () => Date.now()) {
  const token = tokenFromAuthorization(authorization);
  if (!token) return null;
  return (await store.findActiveSession(digestToken(token), new Date(now()))) ?? null;
}

export async function logout(store, authorization) {
  const token = tokenFromAuthorization(authorization);
  if (!token) return false;
  return (await store.deleteSession(digestToken(token))) === 1;
}

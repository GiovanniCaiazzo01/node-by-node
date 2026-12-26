/** Account policy after a trusted cryptographic ID-token verification step. */
export async function resolveGoogleUser({ claims, identities, clientId, nonce, nowSeconds }) {
  if (!claims || typeof claims !== 'object' ||
      !['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) ||
      claims.aud !== clientId ||
      !Number.isFinite(claims.exp) || claims.exp <= nowSeconds ||
      typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 255 ||
      typeof claims.nonce !== 'string' || claims.nonce !== nonce) {
    throw new Error('Google identity claims rejected');
  }

  // Provider and subject identify the account. An email address does not.
  const existing = await identities.findByGoogleSubject(claims.sub);
  if (existing) return existing;

  // This course elects not to provision accounts without a verified email.
  if (claims.email_verified !== true ||
      typeof claims.email !== 'string' || !claims.email || claims.email.length > 320) {
    throw new Error('Verified email required for new Google account');
  }
  if (await identities.existsByEmail(claims.email)) {
    throw new Error('Explicit account linking required');
  }
  // A real database must enforce UNIQUE(provider, subject) atomically.
  return identities.createGoogleUser({ googleSub: claims.sub, verifiedEmail: claims.email });
}

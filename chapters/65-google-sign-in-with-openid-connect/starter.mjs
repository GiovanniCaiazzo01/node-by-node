// A deliberately unsafe lab candidate: it silently links accounts by email.
export async function resolveGoogleUser({ claims, identities }) {
  const local = await identities.findByEmail(claims.email);
  if (local) return local;
  return identities.createGoogleUser({ googleSub: claims.sub, verifiedEmail: claims.email });
}

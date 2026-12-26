import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (process.argv.length !== 3) {
  console.error('Usage: node check.mjs ./candidate.mjs');
  process.exit(2);
}
try {
  const candidate = await import(pathToFileURL(resolve(process.argv[2])).href);
  if (typeof candidate.resolveGoogleUser !== 'function') throw new Error('Export resolveGoogleUser');
  function fixture({ existingSubject = null, existingEmail = false } = {}) {
    const calls = [];
    const identities = {
      async findByGoogleSubject(sub) { calls.push(['subject', sub]); return existingSubject; },
      async existsByEmail(email) { calls.push(['email', email]); return existingEmail; },
      async createGoogleUser(info) { calls.push(['create', info]); return { id: 8 }; },
      // The flawed starter tries this unrelated, unsafe email-based lookup.
      async findByEmail(email) { calls.push(['unsafe-email', email]); return existingEmail ? { id: 99 } : null; },
    };
    return { identities, calls };
  }
  const claims = { iss: 'https://accounts.google.com', aud: 'known-client',
    exp: 1900000300, sub: 'google-unique-77', nonce: 'known-nonce',
    email: 'reader@example.test', email_verified: true };
  const input = (f, overrides = {}) => ({ claims: { ...claims, ...overrides },
    identities: f.identities, clientId: 'known-client', nonce: 'known-nonce', nowSeconds: 1900000000 });
  const happy = fixture();
  if ((await candidate.resolveGoogleUser(input(happy)))?.id !== 8 ||
      happy.calls.filter(([name]) => name === 'create').length !== 1) {
    throw new Error('verified new identity must create one Google-bound user');
  }
  const collision = fixture({ existingEmail: true });
  let message = '';
  try { await candidate.resolveGoogleUser(input(collision)); } catch (e) { message = e.message; }
  if (!message.includes('link') || collision.calls.some(([name]) => name === 'create') ||
      collision.calls.some(([name]) => name === 'unsafe-email')) {
    throw new Error('same email must require explicit linking, not silent login');
  }
  const existing = fixture({ existingSubject: { id: 14 } });
  if ((await candidate.resolveGoogleUser(input(existing)))?.id !== 14 ||
      existing.calls.some(([name]) => name === 'create')) {
    throw new Error('existing subject must resolve to its linked user');
  }
  for (const bad of [
    { aud: 'attacker-client' }, { iss: 'https://example.test' },
    { exp: 1899999999 }, { nonce: 'wrong-nonce' }, { sub: '' },
    { email_verified: false },
  ]) {
    const f = fixture();
    let rejected = false;
    try { await candidate.resolveGoogleUser(input(f, bad)); } catch { rejected = true; }
    if (!rejected || f.calls.some(([name]) => name === 'create')) {
      throw new Error('bad claim must not create or authorize an account');
    }
  }
  console.log('PASS: subject binding, explicit linking and invalid claims');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}

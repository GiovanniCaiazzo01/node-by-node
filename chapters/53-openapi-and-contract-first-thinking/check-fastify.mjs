// Run only with installed Fastify 5 and @fastify/swagger 9. Never starts a listener.
import { buildFastifySlice } from './fastify-slice.mjs';
import { compareFastifyDocument } from './compare-fastify.mjs';

const unsafe = process.argv[2] === '--unsafe';
if (process.argv.length > (unsafe ? 3 : 2)) {
  console.error('Usage: node check-fastify.mjs [--unsafe]');
  process.exitCode = 2;
} else {
  let app;
  try {
    const fixture = await buildFastifySlice({ omitAdminSecurity: unsafe });
    app = fixture.app;
    const { owner, other, admin } = fixture.tokens;
    const doc = app.swagger();
    const issues = compareFastifyDocument(doc);
    const inject = (method, url, token, payload) => app.inject({
      method, url, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
      ...(payload ? { payload } : {}),
    });
    const checks = [
      ['owner read', 200, await inject('GET', '/tickets/10', owner)],
      ['missing session', 401, await inject('GET', '/tickets/10')],
      ['missing session, invalid body', 401, await inject('PATCH', '/admin/tickets/10/status', undefined, { status: 'bogus' })],
      ['other owner', 404, await inject('GET', '/tickets/10', other)],
      ['invalid path', 400, await inject('GET', '/tickets/nope', owner)],
      ['non-admin change', 403, await inject('PATCH', '/admin/tickets/10/status', owner,
        { expectedStatus: 'open', status: 'in_progress' })],
      ['invalid transition', 400, await inject('PATCH', '/admin/tickets/10/status', admin,
        { expectedStatus: 'open', status: 'resolved' })],
      ['admin change', 200, await inject('PATCH', '/admin/tickets/10/status', admin,
        { expectedStatus: 'open', status: 'in_progress' })],
      ['stale change', 409, await inject('PATCH', '/admin/tickets/10/status', admin,
        { expectedStatus: 'open', status: 'in_progress' })],
    ];
    for (const [name, expected, reply] of checks) {
      if (reply.statusCode !== expected) issues.push(`${name}: expected ${expected}, got ${reply.statusCode}`);
      if (expected === 401 && reply.headers['www-authenticate'] !== 'Bearer') issues.push(`${name}: missing WWW-Authenticate: Bearer`);
    }
    for (const name of ['owner read', 'admin change']) {
      const reply = checks.find(item => item[0] === name)?.[2];
      const payload = reply?.json();
      if (payload?.internalNote !== undefined || (name === 'owner read' && payload?.ownerId !== undefined))
        issues.push(`${name}: private field escaped`);
    }
    const unauthorized = checks.find(item => item[0] === 'non-admin change')?.[2];
    if (unauthorized?.json()?.error !== 'Administrator role required')
      issues.push('Non-admin response body drifted');
    if (issues.length) {
      console.error(issues.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('PASS: generated Fastify contract and nine HTTP cases');
    }
  } catch (error) {
    console.error(`Integration not verified: ${error.message}`);
    process.exitCode = 2;
  } finally {
    if (app) await app.close();
  }
}

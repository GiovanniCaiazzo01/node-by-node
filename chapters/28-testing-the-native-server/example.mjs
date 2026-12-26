import { createSecurityServer } from '../27-trust-boundaries-and-http-security/solution.js';
import { withServer, send } from './test-helpers.mjs';

await withServer(createSecurityServer, async (port) => {
  for (const request of [
    { method: 'GET', path: '/tickets' },
    { method: 'HEAD', path: '/tickets' },
    { method: 'GET', path: '/missing' },
  ]) {
    const response = await send(port, request);
    console.log(`${request.method} ${request.path}: ${response.status}; body bytes: ${response.body.length}`);
  }
});
console.log('Test server closed.');

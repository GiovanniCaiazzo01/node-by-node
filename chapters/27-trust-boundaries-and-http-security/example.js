import { once } from 'node:events';
import { createSecurityServer } from './solution.js';

const server = createSecurityServer();
server.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/tickets`;
  for (const origin of ['https://desk.example', 'https://stranger.example']) {
    const response = await fetch(url, { headers: { Origin: origin } });
    console.log(`${origin}: HTTP ${response.status}; allow-origin: ${response.headers.get('access-control-allow-origin') ?? 'none'}`);
    await response.arrayBuffer();
  }
  const preflight = await fetch(url, { method: 'OPTIONS', headers: {
    Origin: 'https://desk.example',
    'Access-Control-Request-Method': 'GET',
    'Access-Control-Request-Headers': 'x-client-label',
  } });
  console.log(`Preflight: HTTP ${preflight.status}; allow-methods: ${preflight.headers.get('access-control-allow-methods')}`);
  await preflight.arrayBuffer();
} finally {
  await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
}
